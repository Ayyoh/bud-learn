import type { TutorMessage } from "@budlearn/contracts";
import type { ReactNode } from "react";
import { ChatHeader } from "./chat-header";
import { ChatMessages } from "./chat-messages";
import { Composer } from "./composer";
import { useTutorChat } from "./use-tutor-chat";

interface ChatProps {
  id: string;
  initialMessages: TutorMessage[];
  /** Topic for a new chat, chosen before the first message. */
  topicId?: string | undefined;
  onStart?: () => void;
  /** Shown until the first message. */
  intro: ReactNode;
}

export function Chat({ id, initialMessages, topicId, onStart, intro }: ChatProps) {
  const chat = useTutorChat({ id, initialMessages, topicId });
  const { messages, busy } = chat;
  return (
    <div className="flex min-h-[calc(100dvh-8rem)] flex-col md:min-h-[calc(100dvh-6rem)]">
      {messages.some(({ role }) => role === "assistant") && <ChatHeader conversationId={id} disabled={busy} />}
      {messages.length === 0 && intro}
      <ChatMessages chat={chat} />
      <div className="sticky bottom-0 mt-auto bg-background pt-2 pb-4">
        <Composer
          busy={busy}
          onStop={chat.stop}
          onSend={(text) => {
            chat.send(text);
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
