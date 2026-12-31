import type { Source } from "@budlearn/contracts";
import { Button } from "@/components/ui/button";
import { ShareButton } from "@/features/sharing";
import { Answer } from "./answer";
import { chatErrorMessage } from "./chat-error";
import { textOf, type TutorChat } from "./use-tutor-chat";

const NO_SOURCES: Source[] = [];

export function ChatMessages({ chat }: { chat: TutorChat }) {
  const { messages, busy, waiting, error, unanswered, retry } = chat;
  return (
    <div role="log" aria-label="Conversation" aria-busy={busy} className="space-y-8 pb-8">
      {messages.map((message, index) => {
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
            {/* Only once it is finished, since what is shared is the saved answer. */}
            {!(busy && index === messages.length - 1) && (
              <ShareButton item={{ type: "answer", messageId: message.id }} className="mt-2 -ml-2 text-muted-foreground" />
            )}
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
          <Button variant="outline" size="sm" onClick={retry}>
            Try again
          </Button>
        </div>
      )}
    </div>
  );
}
