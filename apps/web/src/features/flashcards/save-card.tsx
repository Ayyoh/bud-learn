import { type CardInput, cardInputSchema, DECK_MAX_CARDS, newOwnSetSchema } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { FormField } from "@/components/form-field";
import { NativeSelect } from "@/components/native-select";
import { LoadError, Loading } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { useFirstIssue } from "@/lib/forms";
import { CardFields } from "./card-fields";
import { decksQuery, useSaveCard } from "./queries";

const [FRONT_MAX, BACK_MAX] = [500, 1000];
const NEW = "";

/** Turns something the student read elsewhere into a flashcard, in one of their decks or a new one. */
export function SaveCard({ front, back, onDone }: { front: string; back: string; onDone: () => void }) {
  const { data, isError, refetch } = useQuery(decksQuery);
  if (!data) {
    if (isError) return <LoadError message="Couldn't load your decks." onRetry={() => void refetch()} />;
    return <Loading label="Loading your decks…" />;
  }
  const decks = data.filter(({ status, cardCount }) => status === "ready" && cardCount < DECK_MAX_CARDS);
  return <SaveCardForm decks={decks} initial={{ front: front.slice(0, FRONT_MAX), back: back.slice(0, BACK_MAX), difficulty: "medium" }} isCut={back.length > BACK_MAX} onDone={onDone} />;
}

interface SaveCardFormProps {
  decks: { id: string; title: string }[];
  initial: CardInput;
  /** Whether the text was too long for a card. */
  isCut: boolean;
  onDone: () => void;
}

function SaveCardForm({ decks, initial, isCut, onDone }: SaveCardFormProps) {
  const deckId = useId();
  const [card, setCard] = useState(initial);
  const [chosen, setChosen] = useState(decks[0]?.id ?? NEW);
  const [title, setTitle] = useState("");
  const [saved, setSaved] = useState<{ id: string; title: string } | null>(null);
  const issue = useFirstIssue();
  const saving = useSaveCard(
    async (input) => {
      const deck = decks.find(({ id }) => id === chosen);
      if (deck) await api.addFlashcard(deck.id, input);
      setSaved(deck ?? { title: title.trim(), id: (await api.createOwnDeck({ title: title.trim(), topicId: null, cards: [input] })).id });
    },
    () => {},
  );

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (saving.isPending) return;
    const deck = chosen === NEW ? newOwnSetSchema.safeParse({ title, topicId: null }) : null;
    const parsed = cardInputSchema.safeParse(card);
    issue.show(deck?.error ?? parsed.error);
    if (parsed.success && !deck?.error) saving.mutate(parsed.data);
  }

  if (saved) {
    return (
      <div role="status" className="space-y-4 py-4 text-center">
        <p className="flex items-center justify-center gap-2 text-sm">
          <Check aria-hidden className="size-4" />
          Saved to {saved.title}.
        </p>
        <div className="flex justify-center gap-2">
          <Button autoFocus onClick={onDone}>
            Done
          </Button>
          <Button asChild variant="outline">
            <Link to="/flashcards/$id" params={{ id: saved.id }}>
              Open deck
            </Link>
          </Button>
        </div>
      </div>
    );
  }
  return (
    <form ref={issue.form} noValidate aria-label="Save as a flashcard" onSubmit={handleSubmit} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={deckId}>Deck</Label>
          <NativeSelect id={deckId} className="w-full" value={chosen} onChange={(event) => setChosen(event.target.value)}>
            {decks.map((deck) => (
              <option key={deck.id} value={deck.id}>
                {deck.title}
              </option>
            ))}
            <option value={NEW}>New deck…</option>
          </NativeSelect>
        </div>
        {chosen === NEW && <FormField label="Name of the deck" maxLength={120} value={title} error={issue.at("title")} onChange={(event) => setTitle(event.target.value)} />}
      </div>
      <CardFields card={card} onChange={setCard} errorFor={issue.at} />
      {isCut && <p className="text-sm text-muted-foreground">It was too long for one card, so the end is missing. Shorten it to what you want to remember.</p>}
      {saving.error && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(saving.error, "Couldn't save the card. Try again.")}
        </p>
      )}
      <Button type="submit" disabled={saving.isPending}>
        {saving.isPending ? "Saving…" : "Save card"}
      </Button>
    </form>
  );
}
