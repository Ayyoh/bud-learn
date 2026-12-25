import { ApiError } from "@budlearn/api-client";
import {
  type CreateQuiz,
  difficulties,
  type Difficulty,
  type NewStudySet,
  QUIZ_SIZES,
  questionTypes,
  type QuestionType,
} from "@budlearn/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Choices } from "@/features/study/choices";
import type { StudySearch } from "@/features/study/search";
import { StudyForm } from "@/features/study/study-form";
import { api } from "@/lib/api";
import { difficultyLabels, typeLabels } from "./labels";
import { quizzesQuery } from "./queries";

export function QuizForm({ initial, onCreated }: { initial: StudySearch; onCreated: (id: string) => void }) {
  const queryClient = useQueryClient();
  const [types, setTypes] = useState<QuestionType[]>(["multiple_choice", "true_false", "identification"]);
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [count, setCount] = useState<CreateQuiz["count"]>(10);
  const [noTypes, setNoTypes] = useState(false);
  const create = useMutation({
    mutationFn: api.createQuiz,
    onSuccess: async ({ id }) => {
      await queryClient.invalidateQueries({ queryKey: quizzesQuery.queryKey, exact: true });
      onCreated(id);
    },
  });

  function handleSubmit(set: NewStudySet) {
    setNoTypes(types.length === 0);
    if (types.length > 0) create.mutate({ ...set, types, difficulty, count });
  }

  const failure = create.error && (create.error instanceof ApiError ? create.error.message : "Couldn't start the quiz. Try again.");
  return (
    <StudyForm
      initial={initial}
      submitLabel={create.isPending ? "Starting…" : "Create quiz"}
      pending={create.isPending}
      problem={noTypes ? "Choose at least one kind of question." : failure}
      onSubmit={handleSubmit}
    >
      <Choices
        multiple
        legend="Kinds of question"
        name="types"
        options={questionTypes.map((value) => ({ value, label: typeLabels[value] }))}
        selected={types}
        onChange={setTypes}
      />
      <div className="flex flex-wrap gap-x-10 gap-y-5">
        <Choices
          legend="Difficulty"
          name="difficulty"
          options={difficulties.map((value) => ({ value, label: difficultyLabels[value] }))}
          selected={[difficulty]}
          onChange={([value]) => value && setDifficulty(value)}
        />
        <Choices
          legend="Questions"
          name="count"
          options={QUIZ_SIZES.map((value) => ({ value, label: value }))}
          selected={[count]}
          onChange={([value]) => value && setCount(value)}
        />
      </div>
    </StudyForm>
  );
}
