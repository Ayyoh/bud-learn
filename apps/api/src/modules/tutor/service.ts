import {
  citedNumbers,
  type ConversationDetail,
  normalizeCitations,
  type SendMessage,
  type Source,
  splitCitations,
} from "@budlearn/contracts";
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
import type { DocumentRepository } from "../documents/repository.ts";
import type { DocumentService } from "../documents/service.ts";
import type { PlannerService } from "../planner/service.ts";
import type { ProfileRepository } from "../profile/repository.ts";
import type { ProgressService } from "../progress/service.ts";
import type { SubjectRepository } from "../subjects/repository.ts";
import { messagesToSummarize, recentHistory } from "./history.ts";
import { buildInstructions, formatSources, type OpenDocument, SUMMARY_INSTRUCTIONS } from "./prompt.ts";
import type { StoredMessage, TutorRepository } from "./repository.ts";

const MAX_OUTPUT_TOKENS = 1500;
const SUMMARY_MAX_OUTPUT_TOKENS = 800;
const PLAN_STEPS_SHOWN = 3;

interface TutorDependencies {
  conversations: TutorRepository;
  subjects: SubjectRepository;
  profiles: ProfileRepository;
  documents: DocumentRepository;
  documentService: DocumentService;
  progress: ProgressService;
  planner: PlannerService;
  models: Models;
  dailyLimit: number;
}

export type AnswerResult = { response: Response } | { problem: "not-found" | "daily-limit" };

/** Passage numbers restart with every answer, so old ones would point at the wrong passage. */
const withoutCitations = (text: string) =>
  splitCitations(text)
    .filter((part) => typeof part === "string")
    .join("");

/** A follow-up like "why?" means little alone, so the question before it is searched for too. */
const searchTextFrom = (history: StoredMessage[]) =>
  history
    .filter(({ role }) => role === "user")
    .slice(-2)
    .map(({ content }) => content)
    .join("\n");

export function createTutorService(dependencies: TutorDependencies) {
  const { conversations, subjects, profiles, documents, documentService, progress, planner, models, dailyLimit } = dependencies;

  async function openDocument(userId: string, documentId: string, history: StoredMessage[]): Promise<OpenDocument | null> {
    const [document, sources] = await Promise.all([
      documents.find(userId, documentId),
      documentService.findSources(userId, searchTextFrom(history), documentId),
    ]);
    return document && { name: document.name, guide: document.guide.content, sources };
  }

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
      const { title, topic, document, updatedAt } = found;
      const messages = await conversations.messages(id);
      return {
        id,
        title,
        topic,
        document,
        updatedAt,
        messages: messages.map(({ id, role, content, sources }) => ({ id, role, content, sources })),
      };
    },

    /** Saves the question and streams the answer, which is saved when it ends or the student stops it. */
    async answer(userId: string, input: SendMessage, abortSignal: AbortSignal): Promise<AnswerResult> {
      const { conversationId } = input;
      if (input.topicId && !(await subjects.ownsTopic(userId, input.topicId))) return { problem: "not-found" };
      if (input.documentId && (await documents.find(userId, input.documentId))?.status !== "ready") {
        return { problem: "not-found" };
      }

      const usageId = await conversations.reserveUsage(userId, dailyLimit);
      if (!usageId) return { problem: "daily-limit" };

      try {
        const saved = await conversations.saveQuestion(userId, input);
        const conversation = saved ? await conversations.find(userId, conversationId) : null;
        if (!conversation) {
          await conversations.releaseUsage(usageId);
          return { problem: "not-found" };
        }
        const [history, profile, existingSubjects, searchableDocuments, topicProgress, nextTasks] = await Promise.all([
          conversations.messages(conversationId, conversation.summarizedThrough),
          profiles.get(userId),
          conversation.topic ? [] : subjects.list(userId),
          conversation.document ? [] : documents.readyNames(userId),
          progress.topics(userId),
          planner.upcoming(userId, PLAN_STEPS_SHOWN),
        ]);
        const opened = conversation.document && (await openDocument(userId, conversation.document.id, history));
        /** Every passage the tutor was shown for this answer. */
        const sources: Source[] = opened ? [...opened.sources] : [];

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

        const searchDocuments = tool({
          description: "Search the text of the student's uploaded documents. Returns numbered passages to cite.",
          inputSchema: z.object({
            query: z.string().trim().min(1).max(300).describe("What to look for, as a full question or phrase"),
          }),
          execute: async ({ query }) => {
            const found = await documentService.findSources(userId, query);
            // Numbered here because the model may run two searches at once.
            const numbered = found.map((source) => ({ ...source, number: sources.length + source.number }));
            sources.push(...numbered);
            return { passages: formatSources(numbered) };
          },
        });

        const canSetTopic = !conversation.topic;
        const canSearch = searchableDocuments.length > 0;
        const result = streamText({
          ...models.tutor,
          instructions: buildInstructions({
            profile,
            conversation,
            subjects: existingSubjects,
            openDocument: opened,
            searchableDocuments,
            topicProgress,
            nextTasks,
          }),
          messages: recentHistory(history).map(({ role, content }) => ({
            role,
            content: role === "assistant" ? withoutCitations(content) : content,
          })),
          tools: { ...(canSetTopic && { setConversationTopic }), ...(canSearch && { searchDocuments }) },
          stopWhen: isStepCount(3),
          // Each tool is used at most once per reply; after that the model must answer in text.
          prepareStep: ({ stepNumber, steps }) => {
            if (stepNumber === 0) return {};
            const searched = steps.some(({ toolCalls }) => toolCalls.some((call) => call?.toolName === "searchDocuments"));
            return canSearch && !searched && stepNumber === 1
              ? { activeTools: ["searchDocuments"] }
              : { toolChoice: "none" };
          },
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
          messageMetadata: ({ part }) => (part.type === "finish" && sources.length > 0 ? { sources } : undefined),
          onError: describeAiError,
          onEnd: async ({ responseMessage, isAborted, isCancelled }) => {
            const content = normalizeCitations(
              responseMessage.parts
                .flatMap((part) => (part.type === "text" ? [part.text] : []))
                .join("\n\n")
                .trim(),
            );
            const cited = citedNumbers(content);
            try {
              if (content) {
                await conversations.saveAnswer(conversationId, {
                  id: responseMessage.id,
                  content,
                  sources: sources.filter(({ number }) => cited.has(number)),
                });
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
