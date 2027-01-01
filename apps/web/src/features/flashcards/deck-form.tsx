import { type CreateDeck, DECK_SIZES } from "@budlearn/contracts";
import { useState } from "react";
import { Choices } from "@/components/choices";
import { StudyForm, type StudySearch } from "@/features/study";
import { errorMessage } from "@/lib/errors";
import { useCreateDeck } from "./queries";

export function DeckForm({ initial, onCreated }: { initial: StudySearch; onCreated: (id: string) => void }) {
  const [count, setCount] = useState<CreateDeck["count"]>(10);
  const create = useCreateDeck(onCreated);
  return (
    <StudyForm
      initial={initial}
      submitLabel={create.isPending ? "Starting…" : "Create flashcards"}
      pending={create.isPending}
      problem={create.error && errorMessage(create.error, "Couldn't start the flashcards. Try again.")}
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
