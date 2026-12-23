import type { TutorMessage } from "@budlearn/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ConfirmDelete } from "@/components/confirm-delete";
import { LoadError } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { ChatMessages } from "@/features/tutor/chat-messages";
import { Composer } from "@/features/tutor/composer";
import { useTutorChat } from "@/features/tutor/use-tutor-chat";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { documentConversationQuery } from "./queries";

/** Slow enough to follow by eye. */
const GLIDE = { duration: 700, easing: "cubic-bezier(0.65, 0, 0.35, 1)" };

interface AskingProps {
  /** The student pressed "Ask about this". */
  asking: boolean;
  /** The request was met, so pressing the button again should count as a new one. */
  onAsked: () => void;
  onDismiss: () => void;
}

/** The conversation on a document's page. It isn't stored until the student sends something. */
export function DocumentConversation({ documentId, ...asking }: AskingProps & { documentId: string }) {
  const queryClient = useQueryClient();
  const query = documentConversationQuery(documentId);
  const { data: saved, error, refetch } = useQuery(query);
  // Chosen up front, so nothing restarts when the first message turns the draft into a saved conversation.
  const [draftId, setDraftId] = useState(() => crypto.randomUUID() as string);

  if (saved === undefined) {
    return error && <LoadError message="Couldn't load your conversation." onRetry={() => void refetch()} />;
  }
  const id = saved?.id ?? draftId;
  return (
    <DocumentChat
      key={id}
      id={id}
      documentId={documentId}
      initialMessages={saved?.messages ?? []}
      onDeleted={() => {
        setDraftId(crypto.randomUUID());
        queryClient.setQueryData(query.queryKey, null);
      }}
      {...asking}
    />
  );
}

interface DocumentChatProps extends AskingProps {
  id: string;
  documentId: string;
  initialMessages: TutorMessage[];
  onDeleted: () => void;
}

function DocumentChat({ id, documentId, initialMessages, onDeleted, asking, onAsked, onDismiss }: DocumentChatProps) {
  const chat = useTutorChat({ id, initialMessages, documentId, openAtEnd: false });
  const remove = useMutation({ mutationFn: () => api.deleteConversation(id), onSuccess: onDeleted });
  // The chat lists a sent message a moment later, and the input must not vanish in between.
  const [sent, setSent] = useState(false);
  const started = sent || chat.messages.length > 0;
  const box = useRef<HTMLDivElement>(null);
  const dimming = useRef<HTMLDivElement>(null);
  const floatedAt = useRef<DOMRect>(null);

  useEffect(() => {
    if (!asking) return;
    box.current?.querySelector("textarea")?.focus({ preventScroll: true });
    if (started) {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" });
      onAsked();
    }
  }, [asking, onAsked, started]);

  // Glides the input from where it floated to its place at the bottom, while the dimming fades.
  useLayoutEffect(() => {
    const from = floatedAt.current;
    if (!started || !from || !box.current) return;
    floatedAt.current = null;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // The page is about to follow the conversation to its end, so the landing place is measured from there.
    window.scrollTo({ top: document.documentElement.scrollHeight });
    const to = box.current.getBoundingClientRect();
    box.current.animate(
      [{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)` }, { transform: "none" }],
      GLIDE,
    );
    dimming.current?.animate([{ opacity: 1 }, { opacity: 0 }], GLIDE);
  }, [started]);

  return (
    <>
      {started && (
        <section aria-label="Conversation about this document" className="mt-12 border-t pt-6">
          <div className="mb-6 flex items-center justify-between gap-2">
            <h2 className="font-medium">Conversation</h2>
            <ConfirmDelete
              title="Delete this conversation?"
              description="Its messages will be removed for good. The document and study guide stay."
              onConfirm={() => remove.mutate()}
            >
              <Button
                variant="ghost"
                size="icon"
                aria-label="Delete conversation"
                disabled={chat.busy || remove.isPending}
              >
                <Trash2 aria-hidden />
              </Button>
            </ConfirmDelete>
          </div>
          {remove.isError && (
            <p role="alert" className="mb-4 text-sm text-destructive">
              Couldn't delete the conversation. Try again.
            </p>
          )}
          <ChatMessages chat={chat} />
        </section>
      )}
      {(started || asking) && (
        <div
          ref={dimming}
          aria-hidden
          className={cn(
            "pointer-events-none fixed inset-0 z-10 bg-background/70 md:left-60",
            started ? "opacity-0" : "animate-in fade-in",
          )}
        />
      )}
      {(started || asking) && (
        // One element in both places, so the input keeps its focus while it moves.
        <div
          {...(!started && { role: "dialog", "aria-label": "Ask about this document" })}
          onPointerDown={(event) => {
            if (!started && event.target === event.currentTarget) onDismiss();
          }}
          onKeyDown={(event) => {
            if (!started && event.key === "Escape") onDismiss();
          }}
          className={cn(
            started
              ? "sticky bottom-0 z-20 mt-auto bg-background pt-2 pb-4"
              : "fixed inset-0 z-20 flex animate-in items-center justify-center fade-in md:left-60",
          )}
        >
          <div ref={box} className={cn("w-full", !started && "pointer-events-none max-w-3xl px-5 md:px-10")}>
            <div className={cn("pointer-events-auto rounded-xl", !started && "shadow-2xl")}>
              <Composer
                busy={chat.busy}
                placeholder="Ask about this document"
                onStop={chat.stop}
                onSend={(text) => {
                  if (!started) floatedAt.current = box.current?.getBoundingClientRect() ?? null;
                  setSent(true);
                  chat.send(text);
                  onAsked();
                }}
              />
            </div>
            {started && (
              <p className="mt-2 text-center text-xs text-muted-foreground">
                The tutor can make mistakes. Check important facts.
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
