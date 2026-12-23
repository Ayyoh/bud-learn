import { ApiError } from "@budlearn/api-client";
import type { Flashcard } from "@budlearn/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Trash2 } from "lucide-react";
import { ConfirmDelete } from "@/components/confirm-delete";
import { Loading, LoadError } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { deckQuery, decksQuery } from "@/features/flashcards/queries";
import { difficultyLabels } from "@/features/quizzes/labels";
import { OriginNote } from "@/features/study/origin-note";
import { SetProgress } from "@/features/study/set-progress";
import { Unavailable } from "@/features/study/unavailable";
import { Markdown } from "@/features/tutor/markdown";
import { api } from "@/lib/api";

export const Route = createFileRoute("/_app/flashcards/$id")({ component: DeckPage });

function DeckPage() {
  const { id } = Route.useParams();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const { data: deck, error, refetch } = useQuery(deckQuery(id));
  const remove = useMutation({
    mutationFn: () => api.deleteDeck(id),
    onSuccess: async () => {
      await navigate({ to: "/flashcards" });
      queryClient.removeQueries({ queryKey: deckQuery(id).queryKey });
      await queryClient.invalidateQueries({ queryKey: decksQuery.queryKey });
    },
  });
  const removeCard = useMutation({
    mutationFn: api.deleteFlashcard,
    onSettled: () => queryClient.invalidateQueries({ queryKey: decksQuery.queryKey }),
  });

  if (!deck) {
    if (error instanceof ApiError && error.status === 404) {
      return (
        <Unavailable title="This deck isn't available">
          <Button asChild>
            <Link to="/flashcards">See your flashcards</Link>
          </Button>
        </Unavailable>
      );
    }
    if (error) return <LoadError message="Couldn't load this deck." onRetry={() => void refetch()} />;
    return <Loading label="Loading deck…" />;
  }

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-3 text-muted-foreground">
        <Link to="/flashcards">
          <ArrowLeft aria-hidden />
          Flashcards
        </Link>
      </Button>
      <div className="mt-3 flex items-start justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight wrap-anywhere">{deck.title}</h1>
        <ConfirmDelete
          title="Delete this deck?"
          description="Its cards and your review history for them will be removed for good."
          onConfirm={() => remove.mutate()}
        >
          <Button variant="ghost" size="icon" aria-label="Delete deck" disabled={remove.isPending}>
            <Trash2 aria-hidden />
          </Button>
        </ConfirmDelete>
      </div>
      {(remove.isError || removeCard.isError) && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          Couldn't delete it. Try again.
        </p>
      )}
      {deck.status !== "ready" ? (
        <SetProgress set={deck} noun="flashcards" retry={() => api.retryDeck(id).then(() => refetch())} />
      ) : (
        <>
          {deck.coverage && <p className="mt-2 text-sm text-muted-foreground">{deck.coverage}</p>}
          <div className="mt-6">
            {deck.dueCount > 0 ? (
              <Button asChild>
                <Link to="/flashcards/review" search={{ deck: id }}>
                  Review {deck.dueCount} {deck.dueCount === 1 ? "card" : "cards"}
                </Link>
              </Button>
            ) : (
              <NextReview cards={deck.cards} />
            )}
          </div>
          <ul aria-label="Cards" className="mt-10 space-y-3">
            {deck.cards.map((card) => (
              <li key={card.id} className="rounded-xl border bg-card p-5">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">
                      <Markdown text={card.front} />
                    </div>
                    <div className="mt-2 text-muted-foreground">
                      <Markdown text={card.back} />
                    </div>
                  </div>
                  <ConfirmDelete
                    title="Delete this card?"
                    description="The card and its review history will be removed for good."
                    onConfirm={() => removeCard.mutate(card.id)}
                  >
                    <Button variant="ghost" size="icon-sm" aria-label="Delete card" disabled={removeCard.isPending}>
                      <Trash2 aria-hidden />
                    </Button>
                  </ConfirmDelete>
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  {[
                    difficultyLabels[card.difficulty],
                    card.reviewCount > 0 && `Reviewed ${card.reviewCount} ${card.reviewCount === 1 ? "time" : "times"}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  {card.oftenMissed && <span className="font-medium text-foreground"> · Often missed</span>}
                </p>
                {card.origin && (
                  <div className="mt-2">
                    <OriginNote origin={card.origin} />
                  </div>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-8 text-xs text-muted-foreground">Written by AI. Check important facts.</p>
        </>
      )}
    </>
  );
}

function NextReview({ cards }: { cards: Flashcard[] }) {
  const next = cards.map(({ schedule }) => schedule.dueAt).sort()[0];
  if (!next) return <p className="text-sm text-muted-foreground">This deck has no cards left.</p>;
  return (
    <p className="text-sm text-muted-foreground">
      All caught up. Next review: {new Date(next).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
    </p>
  );
}
