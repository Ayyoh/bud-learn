import type { Deck } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Layers, Plus } from "lucide-react";
import { useState } from "react";
import { EmptyNote } from "@/components/empty-note";
import { liftedRow, rowLink, rowList } from "@/components/list-row";
import { LoadError, Loading } from "@/components/query-state";
import { SortableList } from "@/components/sortable-list";
import { Button } from "@/components/ui/button";
import { PageBud } from "@/features/rewards";
import { CreateWindow, isStudySearch, SetRowText, type StudySearch } from "@/features/study";
import { useListOrder } from "@/lib/use-list-order";
import { DeckForm } from "./deck-form";
import { OwnDeckForm } from "./own-deck-form";
import { decksQuery } from "./queries";

/** `search` says what to make a new deck from, when a link asks for one. */
export function FlashcardsPage({ search }: { search: StudySearch }) {
  const navigate = useNavigate();
  const [opened, setOpened] = useState(false);
  const openDeck = (id: string) => void navigate({ to: "/flashcards/$id", params: { id } });
  const { data: decks, isError, refetch } = useQuery(decksQuery);
  const order = useListOrder("decks", decksQuery.queryKey);
  function close() {
    setOpened(false);
    // A link that opened the window did so through the address.
    if (isStudySearch(search)) void navigate({ to: "/flashcards", search: {}, replace: true });
  }
  const due = decks?.reduce((total, { dueCount }) => total + dueCount, 0) ?? 0;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Flashcards
            <PageBud holding="cards" />
          </h1>
          <p className="mt-2 text-muted-foreground">Go over any deck as often as you like.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {due > 0 && (
            <Button asChild>
              <Link to="/flashcards/review">
                Review {due} {due === 1 ? "card" : "cards"}
              </Link>
            </Button>
          )}
          <Button variant={due > 0 ? "outline" : "default"} onClick={() => setOpened(true)}>
            <Plus aria-hidden />
            New deck
          </Button>
        </div>
      </div>
      <CreateWindow
        title="New deck"
        open={opened || isStudySearch(search)}
        onClose={close}
        // Following a link with another source starts the form over.
        aiForm={<DeckForm key={JSON.stringify(search)} initial={search} onCreated={openDeck} />}
        ownForm={<OwnDeckForm onCreated={openDeck} />}
      />
      <section className="mt-10">
        <h2 className="mb-3 font-medium">Your decks</h2>
        {decks ? (
          decks.length > 0 ? (
            <SortableList label="Your decks" items={decks} nameOf={({ title }) => title} className={rowList} liftedClassName={liftedRow} {...order}>
              {(deck) => (
                  <Link to="/flashcards/$id" params={{ id: deck.id }} className={rowLink}>
                    <Layers aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                    <SetRowText set={deck} detail={describe(deck)} noun="deck" />
                  </Link>
              )}
            </SortableList>
          ) : (
            <EmptyNote>No flashcards yet</EmptyNote>
          )
        ) : isError ? (
          <LoadError message="Couldn't load your flashcards." onRetry={() => void refetch()} />
        ) : (
          <Loading label="Loading flashcards…" />
        )}
      </section>
    </>
  );
}

const describe = ({ own, sharedBy, topic, cardCount }: Deck) =>
  [topic?.name, own && "Written by you", sharedBy && `From ${sharedBy}`, `${cardCount} ${cardCount === 1 ? "card" : "cards"}`].filter(Boolean).join(" · ");
