import { DECK_MAX_CARDS, type Flashcard } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { ConfirmDelete } from "@/components/confirm-delete";
import { Markdown } from "@/components/markdown/markdown";
import { LoadError, Loading } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { Unavailable } from "@/components/unavailable";
import { PageBud } from "@/features/rewards";
import { ShareButton } from "@/features/sharing";
import { difficultyLabels, OriginNote, SetProgress } from "@/features/study";
import { api } from "@/lib/api";
import { isNotFound } from "@/lib/errors";
import { CardForm } from "./card-form";
import { deckQuery, useDeleteCard, useDeleteDeck } from "./queries";

export function DeckPage({ id }: { id: string }) {
  const navigate = useNavigate();
  const { data: deck, error, refetch } = useQuery(deckQuery(id));
  /** The card being edited, or "new". */
  const [editing, setEditing] = useState<string | null>(null);
  const closeForm = () => setEditing(null);
  const remove = useDeleteDeck(id, () => navigate({ to: "/flashcards" }));
  const removeCard = useDeleteCard();

  if (!deck) {
    if (isNotFound(error)) {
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
        <h1 className="text-2xl font-semibold tracking-tight wrap-anywhere">
          {deck.title}
          <PageBud small holding="cards" />
        </h1>
        <div className="flex">
          {deck.status === "ready" && deck.cards.length > 0 && <ShareButton item={{ type: "deck", id }} />}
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
          {deck.cards.length === 0 && <p className="mt-2 text-sm text-muted-foreground">This deck has no cards left.</p>}
          <div className="mt-6 flex flex-wrap gap-2">
            {deck.cards.length > 0 && (
              <Button asChild>
                <Link to="/flashcards/review" search={{ deck: id }}>
                  {deck.cards.length === 1 ? "Review 1 card" : `Review all ${deck.cards.length} cards`}
                </Link>
              </Button>
            )}
            {deck.cards.length < DECK_MAX_CARDS && editing !== "new" && (
              <Button variant="outline" onClick={() => setEditing("new")}>
                <Plus aria-hidden />
                Add card
              </Button>
            )}
          </div>
          {editing === "new" && (
            <div className="mt-6">
              <CardForm label="New card" save={(card) => api.addFlashcard(id, card)} onSaved={closeForm} onCancel={closeForm} />
            </div>
          )}
          <ul aria-label="Cards" className="mt-10 space-y-3">
            {deck.cards.map((card) => (
              <li key={card.id}>
                {editing === card.id ? (
                  <CardForm
                    label="Edit card"
                    initial={card}
                    save={(changed) => api.editFlashcard(card.id, changed)}
                    onSaved={closeForm}
                    onCancel={closeForm}
                  />
                ) : (
                  <CardRow
                    card={card}
                    deleting={removeCard.isPending}
                    onEdit={() => setEditing(card.id)}
                    onDelete={() => removeCard.mutate(card.id)}
                  />
                )}
              </li>
            ))}
          </ul>
          {!deck.own && (
            <p className="mt-8 text-xs text-muted-foreground">
              {deck.sharedBy ? `Shared by ${deck.sharedBy}.` : "Written by AI."} Check important facts.
            </p>
          )}
        </>
      )}
    </>
  );
}

interface CardRowProps {
  card: Flashcard;
  deleting: boolean;
  onEdit: () => void;
  onDelete: () => void;
}

function CardRow({ card, deleting, onEdit, onDelete }: CardRowProps) {
  return (
    <div className="rounded-xl border bg-card p-5">
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <div className="font-medium">
            <Markdown text={card.front} />
          </div>
          <div className="mt-2 text-muted-foreground">
            <Markdown text={card.back} />
          </div>
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="Edit card" onClick={onEdit}>
          <Pencil aria-hidden />
        </Button>
        <ConfirmDelete
          title="Delete this card?"
          description="The card and its review history will be removed for good."
          onConfirm={onDelete}
        >
          <Button variant="ghost" size="icon-sm" aria-label="Delete card" disabled={deleting}>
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
    </div>
  );
}
