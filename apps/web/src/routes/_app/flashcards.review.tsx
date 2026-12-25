import { idSchema } from "@budlearn/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { Loading, LoadError } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { decksQuery, reviewCardsQuery } from "@/features/flashcards/queries";
import { ReviewSession, type SessionResult } from "@/features/flashcards/review-session";

export const Route = createFileRoute("/_app/flashcards/review")({
  /** `deck` goes over one whole deck; without it, the cards most worth reviewing from every deck come up. */
  validateSearch: (search: Record<string, unknown>): { deck?: string | undefined } => ({
    deck: idSchema.safeParse(search.deck).data,
  }),
  component: ReviewPage,
});

function ReviewPage() {
  const { deck } = Route.useSearch();
  const queryClient = useQueryClient();
  const [session, setSession] = useState(0);
  const [result, setResult] = useState<SessionResult | null>(null);
  const { data: cards, isError, refetch } = useQuery(reviewCardsQuery(deck, session));
  const { data: decks = [] } = useQuery(decksQuery);
  // A deck can always be gone over again; across decks, there is more only while cards still need it.
  const again = deck !== undefined || decks.reduce((total, { dueCount }) => total + dueCount, 0) > 0;

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-3 text-muted-foreground">
        {deck ? (
          <Link to="/flashcards/$id" params={{ id: deck }}>
            <ArrowLeft aria-hidden />
            Deck
          </Link>
        ) : (
          <Link to="/flashcards">
            <ArrowLeft aria-hidden />
            Flashcards
          </Link>
        )}
      </Button>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight">Review</h1>
      {result ? (
        <div role="status" className="py-12 text-center">
          <p className="font-medium">
            {result.reviewed === 1 ? "1 card reviewed" : `${result.reviewed} cards reviewed`}
          </p>
          <p className="mt-1 mb-6 text-sm text-muted-foreground">
            {result.forgotten === 0
              ? "You remembered every one."
              : `${result.forgotten === 1 ? "1 needed" : `${result.forgotten} needed`} another look.`}
          </p>
          {again ? (
            <Button
              onClick={() => {
                setResult(null);
                setSession(session + 1);
              }}
            >
              {deck ? "Review again" : "Review more"}
            </Button>
          ) : (
            <Button asChild variant="outline">
              <Link to="/flashcards">See your decks</Link>
            </Button>
          )}
        </div>
      ) : cards ? (
        cards.length > 0 ? (
          <ReviewSession
            key={`${deck}-${session}`}
            cards={cards}
            onDone={(done) => {
              setResult(done);
              void queryClient.invalidateQueries({ queryKey: decksQuery.queryKey });
            }}
          />
        ) : (
          <p className="py-12 text-center text-sm text-muted-foreground">
            {deck ? "This deck has no cards left." : "Nothing needs review. Open any deck to go over it again."}
          </p>
        )
      ) : isError ? (
        <LoadError message="Couldn't load your cards." onRetry={() => void refetch()} />
      ) : (
        <Loading label="Loading cards…" />
      )}
    </>
  );
}
