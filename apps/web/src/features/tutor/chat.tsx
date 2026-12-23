import type { Source, TutorMessage } from "@budlearn/contracts";
import { useChat } from "@ai-sdk/react";
import { useQueryClient } from "@tanstack/react-query";
import { DefaultChatTransport, type UIMessage } from "ai";
import { type ReactNode, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { subjectsQuery } from "@/features/subjects/queries";
import { Answer } from "./answer";
import { chatErrorMessage } from "./chat-error";
import { ChatHeader } from "./chat-header";
import { Composer } from "./composer";
import { conversationsQuery } from "./queries";

type ChatMessage = UIMessage<{ sources?: Source[] }>;
const NO_SOURCES: Source[] = [];

const textOf = (message: UIMessage | undefined) =>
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

interface ChatProps {
  id: string;
  initialMessages: TutorMessage[];
  /** Topic for a new chat, chosen before the first message. */
  topicId?: string | undefined;
  /** Document for a new chat, chosen before the first message. */
  documentId?: string | undefined;
  onStart?: () => void;
  /** Shown until the first message. */
  intro: ReactNode;
}

export function Chat({ id, initialMessages, topicId, documentId, onStart, intro }: ChatProps) {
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
  const following = useRef(true);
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

  return (
    <div className="flex min-h-[calc(100dvh-8rem)] flex-col md:min-h-[calc(100dvh-6rem)]">
      {messages.some(({ role }) => role === "assistant") && <ChatHeader conversationId={id} disabled={busy} />}
      {messages.length === 0 && intro}

      <div role="log" aria-label="Conversation" aria-busy={busy} className="space-y-8 pb-8">
        {messages.map((message) => {
          const text = textOf(message);
          if (!text) return null;
          return message.role === "user" ? (
            <div key={message.id} className="ml-auto w-fit max-w-[85%] rounded-2xl bg-secondary px-4 py-2.5">
              <p className="sr-only">You:</p>
              <p className="whitespace-pre-wrap wrap-anywhere">{text}</p>
            </div>
          ) : (
            <div key={message.id}>
              <p className="sr-only">Tutor:</p>
              <Answer text={text} sources={message.metadata?.sources ?? NO_SOURCES} />
            </div>
          );
        })}
        {waiting && (
          <p role="status" className="animate-pulse text-sm text-muted-foreground">
            Thinking…
          </p>
        )}
        {(error || unanswered) && (
          <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
            <p className={error ? "text-destructive" : "text-muted-foreground"}>
              {error ? chatErrorMessage(error) : "This message has no answer yet."}
            </p>
            <Button variant="outline" size="sm" onClick={() => void regenerate(options)}>
              Try again
            </Button>
          </div>
        )}
      </div>

      <div className="sticky bottom-0 mt-auto bg-background pt-2 pb-4">
        <Composer
          busy={busy}
          onStop={() => void stop()}
          onSend={(text) => {
            following.current = true;
            void sendMessage({ text }, options);
            onStart?.();
          }}
        />
        <p className="mt-2 text-center text-xs text-muted-foreground">
          The tutor can make mistakes. Check important facts.
        </p>
      </div>
    </div>
  );
}
