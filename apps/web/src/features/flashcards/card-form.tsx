import { ApiError } from "@budlearn/api-client";
import { type CardInput, cardInputSchema } from "@budlearn/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { useFirstIssue } from "@/features/study/own-form";
import { blankCard, CardFields } from "./card-fields";
import { decksQuery } from "./queries";

interface CardFormProps {
  label: string;
  initial?: CardInput;
  save: (card: CardInput) => Promise<unknown>;
  onSaved: () => void;
  onCancel: () => void;
}

/** Adds one card to a deck, or edits one. */
export function CardForm({ label, initial = blankCard(), save, onSaved, onCancel }: CardFormProps) {
  const queryClient = useQueryClient();
  const [card, setCard] = useState<CardInput>(() => ({
    front: initial.front,
    back: initial.back,
    difficulty: initial.difficulty,
  }));
  const issue = useFirstIssue();
  const saving = useMutation({
    mutationFn: save,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: decksQuery.queryKey });
      onSaved();
    },
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (saving.isPending) return;
    const parsed = cardInputSchema.safeParse(card);
    issue.show(parsed.error);
    if (parsed.success) saving.mutate(parsed.data);
  }

  return (
    <form
      ref={issue.form}
      noValidate
      aria-label={label}
      onSubmit={handleSubmit}
      className="space-y-4 rounded-xl border bg-card p-5"
    >
      <CardFields autoFocus card={card} onChange={setCard} errorFor={issue.at} />
      {saving.error && (
        <p role="alert" className="text-sm text-destructive">
          {saving.error instanceof ApiError ? saving.error.message : "Couldn't save the card. Try again."}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={saving.isPending}>
          {saving.isPending ? "Saving…" : "Save card"}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
