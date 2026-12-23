import { ApiError } from "@budlearn/api-client";
import { type CreateDeck, DECK_SIZES } from "@budlearn/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Choices } from "@/features/study/choices";
import type { StudySearch } from "@/features/study/search";
import { StudyForm } from "@/features/study/study-form";
import { api } from "@/lib/api";
import { decksQuery } from "./queries";

export function DeckForm({ initial, onCreated }: { initial: StudySearch; onCreated: (id: string) => void }) {
  const queryClient = useQueryClient();
  const [count, setCount] = useState<CreateDeck["count"]>(10);
  const create = useMutation({
    mutationFn: api.createDeck,
    onSuccess: async ({ id }) => {
      await queryClient.invalidateQueries({ queryKey: decksQuery.queryKey, exact: true });
      onCreated(id);
    },
  });
  return (
    <StudyForm
      initial={initial}
      submitLabel={create.isPending ? "Starting…" : "Create flashcards"}
      pending={create.isPending}
      problem={create.error && (create.error instanceof ApiError ? create.error.message : "Couldn't start the flashcards. Try again.")}
      onSubmit={(set) => create.mutate({ ...set, count })}
    >
      <Choices
        legend="Cards, at most"
        name="count"
        options={DECK_SIZES.map((value) => ({ value, label: value }))}
        selected={[count]}
        onChange={([value]) => value && setCount(value)}
      />
    </StudyForm>
  );
}
