import { type CardInput, difficulties } from "@budlearn/contracts";
import { useId } from "react";
import { NativeSelect } from "@/components/native-select";
import { TextAreaField } from "@/components/text-area-field";
import { Label } from "@/components/ui/label";
import { difficultyLabels } from "@/features/quizzes/labels";

export const blankCard = (): CardInput => ({ front: "", back: "", difficulty: "medium" });

interface CardFieldsProps {
  card: CardInput;
  onChange: (card: CardInput) => void;
  errorFor: (field: keyof CardInput) => string | undefined;
  autoFocus?: boolean;
}

export function CardFields({ card, onChange, errorFor, autoFocus }: CardFieldsProps) {
  const id = useId();
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextAreaField
          label="Question"
          autoFocus={autoFocus}
          value={card.front}
          error={errorFor("front")}
          onChange={(event) => onChange({ ...card, front: event.target.value })}
        />
        <TextAreaField
          label="Answer"
          value={card.back}
          error={errorFor("back")}
          onChange={(event) => onChange({ ...card, back: event.target.value })}
        />
      </div>
      <div className="flex items-center gap-2">
        <Label htmlFor={id}>Difficulty</Label>
        <NativeSelect
          id={id}
          value={card.difficulty}
          onChange={(event) => {
            const difficulty = difficulties.find((value) => value === event.target.value);
            if (difficulty) onChange({ ...card, difficulty });
          }}
        >
          {difficulties.map((value) => (
            <option key={value} value={value}>
              {difficultyLabels[value]}
            </option>
          ))}
        </NativeSelect>
      </div>
    </>
  );
}
