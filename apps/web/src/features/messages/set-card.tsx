import type { SentSet } from "@budlearn/contracts";
import { useNavigate } from "@tanstack/react-router";
import { Check, Layers, ListChecks, Swords } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAnswerShared } from "@/features/sharing";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";

interface SetCardProps {
  messageId: string;
  set: SentSet;
  mine: boolean;
  /** Of who sent it. */
  sender: string;
  /** The friend it was sent to. Null in a group. */
  receiver: string | null;
  className?: string;
}

/** A quiz or deck that was sent, with the sender's result if they shared that. */
export function SetCard({ messageId, set: { kind, title, score, added, addedBy, sharedId, canAdd }, mine, sender, receiver, className }: SetCardProps) {
  const Icon = kind === "quiz" ? ListChecks : Layers;
  const sent = sharedId ? { sharedId } : canAdd ? { messageId } : null;
  const addedText = !mine ? "Added to your library" : receiver ? `${receiver} added it` : `Added by ${addedBy}`;
  return (
    <div className={cn("rounded-2xl border bg-background p-3.5", className)}>
      {score !== null && (
        <div className="mb-3 flex items-center gap-3 border-b pb-3">
          <span className="text-2xl font-semibold tabular-nums">{score}%</span>
          <p className="text-sm">
            {mine ? "Your result" : `${sender} got this`}
            <span className="block text-xs text-muted-foreground">{mine ? "Let's see who beats it" : "Can you beat it?"}</span>
          </p>
        </div>
      )}
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
          <Icon aria-hidden className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium wrap-anywhere">{title}</p>
          <p className="text-xs text-muted-foreground">{kind === "quiz" ? "Quiz" : "Flashcards"}</p>
        </div>
      </div>
      {sent && <Answer sent={sent} title={title} isChallenge={score !== null} />}
      {added && (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
          <Check aria-hidden className="size-3.5" />
          {addedText}
        </p>
      )}
    </div>
  );
}

interface AnswerProps {
  sent: { sharedId: string } | { messageId: string };
  title: string;
  /** Leads to the quiz right after adding it. */
  isChallenge: boolean;
}

function Answer({ sent, title, isChallenge }: AnswerProps) {
  const navigate = useNavigate();
  const { add, dismiss, isBusy, error } = useAnswerShared(sent, async ({ id }) => {
    if (isChallenge) await navigate({ to: "/quizzes/$id", params: { id } });
  });
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      <Button
        size="sm"
        className="flex-1"
        disabled={isBusy}
        aria-label={isChallenge ? `Take ${title}` : `Add ${title} to your library`}
        onClick={() => add.mutate()}
      >
        {isChallenge && <Swords aria-hidden />}
        {add.isPending ? "Adding…" : isChallenge ? "Take the quiz" : "Add"}
      </Button>
      {"sharedId" in sent && (
        <Button size="sm" variant="ghost" disabled={isBusy} aria-label={`Decline ${title}`} onClick={() => dismiss.mutate()}>
          No thanks
        </Button>
      )}
      {error && (
        <p role="alert" className="basis-full text-xs text-destructive">
          {errorMessage(error, "That didn't work. Try again.")}
        </p>
      )}
    </div>
  );
}
