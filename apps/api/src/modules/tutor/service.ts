import type { ConversationDetail, SendMessage } from "@budlearn/contracts";
import {
  consumeStream,
  createUIMessageStreamResponse,
  generateText,
  isStepCount,
  streamText,
  tool,
  toUIMessageStream,
} from "ai";
import { z } from "zod";
import { describeAiError } from "../../ai/errors.ts";
import type { Models } from "../../ai/models.ts";
import type { ProfileRepository } from "../profile/repository.ts";
import type { SubjectRepository } from "../subjects/repository.ts";
import { messagesToSummarize, recentHistory } from "./history.ts";
import { buildInstructions, SUMMARY_INSTRUCTIONS } from "./prompt.ts";
import type { TutorRepository } from "./repository.ts";

const MAX_OUTPUT_TOKENS = 1500;
const SUMMARY_MAX_OUTPUT_TOKENS = 800;

interface TutorDependencies {
  conversations: TutorRepository;
  subjects: SubjectRepository;
  profiles: ProfileRepository;
  models: Models;
  dailyLimit: number;
}

export type AnswerResult = { response: Response } | { problem: "not-found" | "daily-limit" };

export function createTutorService({ conversations, subjects, profiles, models, dailyLimit }: TutorDependencies) {
  async function summarizeOlderMessages(userId: string, conversationId: string) {
    const conversation = await conversations.find(userId, conversationId);
    if (!conversation) return;
    const older = messagesToSummarize(await conversations.messages(conversationId, conversation.summarizedThrough));
    const last = older.at(-1);
    if (!last) return;

    const transcript = older.map(({ role, content }) => `${role === "user" ? "Student" : "Tutor"}: ${content}`);
    const { text } = await generateText({
      ...models.summary,
      instructions: SUMMARY_INSTRUCTIONS,
      prompt: `Previous notes:\n${conversation.summary || "(none)"}\n\nNew messages:\n${transcript.join("\n\n")}`,
      maxOutputTokens: SUMMARY_MAX_OUTPUT_TOKENS,
      maxRetries: 1,
    });
    if (text.trim()) await conversations.saveSummary(conversationId, text.trim(), last.position);
  }

  return {
    async getConversation(userId: string, id: string): Promise<ConversationDetail | null> {
      const found = await conversations.find(userId, id);
      if (!found) return null;
      const { title, topic, updatedAt } = found;
      const messages = await conversations.messages(id);
      return { id, title, topic, updatedAt, messages: messages.map(({ id, role, content }) => ({ id, role, content })) };
    },

    /** Saves the question and streams the answer, which is saved when it ends or the student stops it. */
    async answer(userId: string, input: SendMessage, abortSignal: AbortSignal): Promise<AnswerResult> {
      const { conversationId } = input;
      if (input.topicId && !(await subjects.ownsTopic(userId, input.topicId))) return { problem: "not-found" };

      const usageId = await conversations.reserveUsage(userId, dailyLimit);
      if (!usageId) return { problem: "daily-limit" };

      try {
        const saved = await conversations.saveQuestion(userId, input);
        const conversation = saved ? await conversations.find(userId, conversationId) : null;
        if (!conversation) {
          await conversations.releaseUsage(usageId);
          return { problem: "not-found" };
        }
        const [history, profile, existingSubjects] = await Promise.all([
          conversations.messages(conversationId, conversation.summarizedThrough),
          profiles.get(userId),
          conversation.topic ? [] : subjects.list(userId),
        ]);

        const setConversationTopic = tool({
          description: "File this conversation under the subject and topic it is about.",
          inputSchema: z.object({
            subject: z.string().trim().min(1).max(80).describe("Broad subject, such as Biology"),
            topic: z.string().trim().min(1).max(80).describe("Specific topic, such as Photosynthesis"),
          }),
          execute: async (choice) => {
            const topicId = await subjects.findOrCreateTopic(userId, choice.subject, choice.topic);
            await conversations.setTopic(userId, conversationId, topicId);
            return { saved: true };
          },
        });

        const result = streamText({
          ...models.tutor,
          instructions: buildInstructions({ profile, conversation, subjects: existingSubjects }),
          messages: recentHistory(history).map(({ role, content }) => ({ role, content })),
          ...(!conversation.topic && { tools: { setConversationTopic } }),
          stopWhen: isStepCount(3),
          // One use per reply: afterwards the model must answer in text.
          prepareStep: ({ stepNumber }) => (stepNumber > 0 ? { toolChoice: "none" } : {}),
          maxOutputTokens: MAX_OUTPUT_TOKENS,
          // The student gets a "Try again" button; silent retries would spend the free quota.
          maxRetries: 0,
          abortSignal,
          onError: ({ error }) => console.error("Tutor model failed:", error instanceof Error ? error.message : error),
          onEnd: ({ totalUsage }) =>
            conversations.recordUsage(usageId, {
              inputTokens: totalUsage.inputTokens ?? null,
              outputTokens: totalUsage.outputTokens ?? null,
            }),
        });

        const stream = toUIMessageStream({
          stream: result.stream,
          sendReasoning: false,
          generateMessageId: () => crypto.randomUUID(),
          onError: describeAiError,
          onEnd: async ({ responseMessage, isAborted, isCancelled }) => {
            const content = responseMessage.parts
              .flatMap((part) => (part.type === "text" ? [part.text] : []))
              .join("\n\n")
              .trim();
            try {
              if (content) {
                await conversations.saveAnswer(conversationId, { id: responseMessage.id, content });
              } else if (!isAborted && !isCancelled) {
                await conversations.releaseUsage(usageId);
              }
            } catch (error) {
              console.error("Saving the tutor's answer failed:", error);
              return;
            }
            // Runs after the reply so the student never waits for it.
            void summarizeOlderMessages(userId, conversationId).catch((error: unknown) =>
              console.error("Summarizing a conversation failed:", error instanceof Error ? error.message : error),
            );
          },
        });
        return { response: createUIMessageStreamResponse({ stream, consumeSseStream: consumeStream }) };
      } catch (error) {
        await conversations.releaseUsage(usageId);
        throw error;
      }
    },
  };
}

export type TutorService = ReturnType<typeof createTutorService>;
