import { type Flashcard, type ReviewRating, reviewRatings } from "@budlearn/contracts";
import { useMutation } from "@tanstack/react-query";
import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { Markdown } from "@/components/markdown/markdown";
import { Button } from "@/components/ui/button";
import { useCollectRewards } from "@/features/rewards";
import { OriginNote } from "@/features/study";
import { api } from "@/lib/api";
import { timeZone } from "@/lib/days";
import { cn } from "@/lib/utils";

const ratingLabels: Record<ReviewRating, string> = { again: "Forgot", hard: "Hard", good: "Good", easy: "Easy" };

interface Turn {
  card: Flashcard;
  /** Sent with the rating, so sending it twice can't count twice. */
  reviewId: string;
}
const turnFor = (card: Flashcard): Turn => ({ card, reviewId: crypto.randomUUID() });

export interface SessionResult {
  reviewed: number;
  forgotten: number;
}

/** Goes through the cards once. A forgotten card comes back at the end until it is remembered. */
export function ReviewSession({ cards, onDone }: { cards: Flashcard[]; onDone: (result: SessionResult) => void }) {
  const [queue, setQueue] = useState(() => cards.map(turnFor));
  const [flipped, setFlipped] = useState(false);
  const [forgotten, setForgotten] = useState<ReadonlySet<string>>(new Set());
  const area = useRef<HTMLDivElement>(null);
  const turn = queue[0];
  const collectRewards = useCollectRewards();
  const rate = useMutation({
    mutationFn: ({ turn, rating }: { turn: Turn; rating: ReviewRating }) =>
      api.reviewFlashcard(turn.card.id, { id: turn.reviewId, rating, timeZone: timeZone() }),
    onSuccess: (updated, { turn, rating }) => {
      collectRewards({ quiet: true });
      const missed = rating === "again" ? new Set(forgotten).add(turn.card.id) : forgotten;
      const rest = queue.slice(1);
      const next = rating === "again" ? [...rest, turnFor(updated)] : rest;
      if (next.length === 0) return onDone({ reviewed: cards.length, forgotten: missed.size });
      setForgotten(missed);
      setQueue(next);
      setFlipped(false);
      area.current?.focus();
    },
  });

  // Ready for Space and the number keys straight away.
  useEffect(() => area.current?.focus(), []);

  if (!turn) return null;
  const { card } = turn;
  const learned = cards.length - new Set(queue.map(({ card }) => card.id)).size;

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.ctrlKey || event.metaKey || event.altKey || rate.isPending) return;
    // Space still presses a button or opens a source reached with Tab.
    if (event.key === " " && event.target === event.currentTarget) {
      event.preventDefault();
      setFlipped(!flipped);
    }
    const rating = reviewRatings[Number(event.key) - 1];
    if (flipped && rating && turn) rate.mutate({ turn, rating });
  }

  return (
    <div
      ref={area}
      role="group"
      aria-label="Flashcard review"
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      className="mt-8 outline-none"
    >
      <p className="mb-3 text-sm text-muted-foreground tabular-nums">
        {learned} of {cards.length} done
      </p>
      {/* A new key per turn shows the next card's question at once instead of turning its answer away. */}
      <div key={turn.reviewId} className="perspective-[1200px]">
        <div
          onClick={() => setFlipped(!flipped)}
          className={cn(
            "grid min-h-72 cursor-pointer transition-transform duration-500 transform-3d",
            flipped && "rotate-y-180",
          )}
        >
          <Face label="Question" hidden={flipped}>
            <Markdown text={card.front} />
          </Face>
          <Face label="Answer" hidden={!flipped} className="rotate-y-180">
            <Markdown text={card.back} />
          </Face>
        </div>
      </div>
      <div className="mt-5 min-h-10">
        {flipped ? (
          <div role="group" aria-label="How well did you know it?" className="grid grid-cols-4 gap-2">
            {reviewRatings.map((rating, index) => (
              <Button
                key={rating}
                variant="outline"
                aria-keyshortcuts={String(index + 1)}
                disabled={rate.isPending}
                onClick={() => rate.mutate({ turn, rating })}
                className="px-1"
              >
                {ratingLabels[rating]}
              </Button>
            ))}
          </div>
        ) : (
          <Button className="w-full" size="lg" onClick={() => setFlipped(true)}>
            Show answer
          </Button>
        )}
      </div>
      {rate.isError && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          Couldn't save that. Choose again.
        </p>
      )}
      <p className="mt-3 hidden text-center text-xs text-muted-foreground md:block">
        Space turns the card. 1 to 4 rate it.
      </p>
      {flipped && card.origin && (
        <div className="mt-4">
          <OriginNote origin={card.origin} />
        </div>
      )}
    </div>
  );
}

function Face({ label, hidden, className, children }: { label: string; hidden: boolean; className?: string; children: ReactNode }) {
  return (
    <div
      role="region"
      aria-label={label}
      inert={hidden}
      className={cn(
        "col-start-1 row-start-1 flex flex-col rounded-xl border bg-card p-6 backface-hidden",
        className,
      )}
    >
      <p aria-hidden className="text-xs text-muted-foreground">
        {label}
      </p>
      <div className="m-auto max-w-full py-4 text-center text-lg">{children}</div>
    </div>
  );
}
