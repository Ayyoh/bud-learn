import { ApiError } from "@budlearn/api-client";
import { type CardInput, createOwnDeckSchema, DECK_MAX_CARDS } from "@budlearn/contracts";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { currentUserQuery } from "@/features/auth/current-user";
import { ignoreEnter, useFirstIssue, useSavedForm } from "@/features/study/own-form";
import { TopicSelect } from "@/features/study/topic-select";
import { api } from "@/lib/api";
import { blankCard, CardFields } from "./card-fields";
import { decksQuery } from "./queries";

interface DraftDeck {
  title: string;
  topicId: string | null;
  cards: (CardInput & { key: string })[];
}

const newCard = () => ({ ...blankCard(), key: crypto.randomUUID() });
const newDeck = (): DraftDeck => ({ title: "", topicId: null, cards: [newCard()] });

export function OwnDeckForm({ onCreated }: { onCreated: (id: string) => void }) {
  const queryClient = useQueryClient();
  const { data: user } = useSuspenseQuery(currentUserQuery);
  const { value: deck, save, clear } = useSavedForm(`budlearn-new-deck-${user?.id}`, newDeck, (saved) => Array.isArray(saved.cards));
  const [added, setAdded] = useState<string>();
  const issue = useFirstIssue();
  const create = useMutation({
    mutationFn: api.createOwnDeck,
    onSuccess: async ({ id }) => {
      clear();
      await queryClient.invalidateQueries({ queryKey: decksQuery.queryKey, exact: true });
      onCreated(id);
    },
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (create.isPending) return;
    const parsed = createOwnDeckSchema.safeParse(deck);
    issue.show(parsed.error);
    if (parsed.success) create.mutate(parsed.data);
  }

  function addCard() {
    const card = newCard();
    setAdded(card.key);
    save({ ...deck, cards: [...deck.cards, card] });
  }

  const problem =
    issue.at("cards") ??
    (create.error && (create.error instanceof ApiError ? create.error.message : "Couldn't save the deck. Try again."));
  return (
    <form ref={issue.form} noValidate onSubmit={handleSubmit} onKeyDown={ignoreEnter} className="space-y-4">
      <div className="space-y-5 rounded-xl border bg-card p-5">
        <FormField
          label="Title"
          placeholder="For example, Chapter 3 vocabulary"
          value={deck.title}
          error={issue.at("title")}
          onChange={(event) => save({ ...deck, title: event.target.value })}
        />
        <TopicSelect value={deck.topicId} onChange={(topicId) => save({ ...deck, topicId })} />
      </div>
      {deck.cards.map((card, index) => (
        <fieldset key={card.key} className="space-y-4 rounded-xl border bg-card p-5">
          <legend className="sr-only">Card {index + 1}</legend>
          <div className="flex items-center justify-between">
            <p aria-hidden className="text-sm font-medium">
              Card {index + 1}
            </p>
            {deck.cards.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove card ${index + 1}`}
                onClick={() => save({ ...deck, cards: deck.cards.filter(({ key }) => key !== card.key) })}
              >
                <Trash2 aria-hidden />
              </Button>
            )}
          </div>
          <CardFields
            autoFocus={card.key === added}
            card={card}
            errorFor={(field) => issue.at(`cards.${index}.${field}`)}
            onChange={(changed) =>
              save({ ...deck, cards: deck.cards.map((other) => (other.key === card.key ? { ...changed, key: card.key } : other)) })
            }
          />
        </fieldset>
      ))}
      {deck.cards.length < DECK_MAX_CARDS && (
        <Button type="button" variant="outline" className="w-full border-dashed" onClick={addCard}>
          <Plus aria-hidden />
          Add card
        </Button>
      )}
      {problem && (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
      <Button type="submit" disabled={create.isPending}>
        {create.isPending ? "Saving…" : "Save deck"}
      </Button>
    </form>
  );
}
