import type { Source, TutorMessage } from "@budlearn/contracts";
import { useChat } from "@ai-sdk/react";
import { useQueryClient } from "@tanstack/react-query";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useEffect, useRef } from "react";
import { subjectsQuery } from "@/features/subjects/queries";
import { conversationsQuery } from "./queries";

export type ChatMessage = UIMessage<{ sources?: Source[] }>;

export const textOf = (message: UIMessage | undefined) =>
  (message?.parts ?? [])
    .flatMap((part) => (part.type === "text" ? [part.text] : []))
    .join("\n\n")
    .trim();

// The server keeps the history, so only the student's latest message is sent.
const transport = new DefaultChatTransport<ChatMessage>({
  api: "/api/tutor/messages",
  prepareSendMessagesRequest: ({ id, messages, body }) => {
    const question = messages.findLast(({ role }) => role === "user");
    return { body: { ...body, conversationId: id, messageId: question?.id, text: textOf(question) } };
  },
});

interface TutorChatOptions {
  id: string;
  initialMessages: TutorMessage[];
  /** Topic for a new chat, chosen before the first message. */
  topicId?: string | undefined;
  /** Document for a new chat, chosen before the first message. */
  documentId?: string | undefined;
  /** Whether a saved conversation opens at its latest message. */
  openAtEnd?: boolean;
}

/** A conversation with the tutor, and scrolling that follows its replies. */
export function useTutorChat({ id, initialMessages, topicId, documentId, openAtEnd = true }: TutorChatOptions) {
  const queryClient = useQueryClient();
  const { messages, sendMessage, regenerate, stop, status, error } = useChat<ChatMessage>({
    id,
    messages: initialMessages.map(({ id, role, content, sources }) => ({
      id,
      role,
      metadata: { sources },
      parts: [{ type: "text", text: content }],
    })),
    generateId: () => crypto.randomUUID(),
    transport,
    onFinish: () => {
      void queryClient.invalidateQueries({ queryKey: conversationsQuery.queryKey });
      void queryClient.invalidateQueries({ queryKey: subjectsQuery.queryKey });
    },
  });
  const busy = status === "submitted" || status === "streaming";
  const last = messages.at(-1);
  const waiting = busy && !(last?.role === "assistant" && textOf(last));
  // A stopped or interrupted chat can be left with an unanswered question.
  const unanswered = !busy && last?.role === "user";
  const options = { body: { topicId: topicId ?? null, documentId: documentId ?? null } };

  // Follow the reply down the page unless the student has scrolled up to read.
  const following = useRef(openAtEnd);
  useEffect(() => {
    const track = () => {
      following.current = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 80;
    };
    window.addEventListener("scroll", track, { passive: true });
    return () => window.removeEventListener("scroll", track);
  }, []);
  useEffect(() => {
    if (messages.length > 0 && following.current) window.scrollTo({ top: document.documentElement.scrollHeight });
  }, [messages, waiting]);

  return {
    messages,
    busy,
    waiting,
    unanswered,
    error,
    send: (text: string) => {
      following.current = true;
      void sendMessage({ text }, options);
    },
    retry: () => void regenerate(options),
    stop: () => void stop(),
  };
}

export type TutorChat = ReturnType<typeof useTutorChat>;
