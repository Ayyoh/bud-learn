import { createOwnQuizSchema, difficulties, type Difficulty, OWN_QUIZ_MAX_QUESTIONS } from "@budlearn/contracts";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Choices } from "@/components/choices";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { currentUserQuery } from "@/features/auth";
import { difficultyLabels } from "@/features/study";
import { TopicSelect } from "@/features/subjects";
import { errorMessage } from "@/lib/errors";
import { ignoreEnter, useFirstIssue, useSavedForm } from "@/lib/forms";
import { type DraftQuestion, newQuestion, toQuestionInput } from "./own-question";
import { QuestionFields } from "./own-question-fields";
import { useCreateOwnQuiz } from "./queries";

interface DraftQuiz {
  title: string;
  topicId: string | null;
  difficulty: Difficulty;
  questions: DraftQuestion[];
}

const newQuiz = (): DraftQuiz => ({ title: "", topicId: null, difficulty: "medium", questions: [newQuestion()] });

export function OwnQuizForm({ onCreated }: { onCreated: (id: string) => void }) {
  const { data: user } = useSuspenseQuery(currentUserQuery);
  const { value: quiz, save, clear } = useSavedForm(`budlearn-new-quiz-${user?.id}`, newQuiz, (saved) => Array.isArray(saved.questions));
  const [added, setAdded] = useState<string>();
  const issue = useFirstIssue();
  const create = useCreateOwnQuiz(clear, onCreated);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (create.isPending) return;
    const parsed = createOwnQuizSchema.safeParse({ ...quiz, questions: quiz.questions.map(toQuestionInput) });
    issue.show(parsed.error);
    if (parsed.success) create.mutate(parsed.data);
  }

  function addQuestion() {
    // Quizzes often repeat one kind of question.
    const question = newQuestion(quiz.questions.at(-1)?.type);
    setAdded(question.key);
    save({ ...quiz, questions: [...quiz.questions, question] });
  }

  const problem =
    issue.at("questions") ??
    (create.error && errorMessage(create.error, "Couldn't save the quiz. Try again."));
  return (
    <form ref={issue.form} noValidate onSubmit={handleSubmit} onKeyDown={ignoreEnter} className="space-y-5">
      <div className="space-y-5">
        <FormField
          label="Title"
          placeholder="For example, Friday's history test"
          value={quiz.title}
          error={issue.at("title")}
          onChange={(event) => save({ ...quiz, title: event.target.value })}
        />
        <TopicSelect value={quiz.topicId} onChange={(topicId) => save({ ...quiz, topicId })} />
        <Choices
          legend="Difficulty"
          name="own-difficulty"
          options={difficulties.map((value) => ({ value, label: difficultyLabels[value] }))}
          selected={[quiz.difficulty]}
          onChange={([difficulty]) => difficulty && save({ ...quiz, difficulty })}
        />
      </div>
      {quiz.questions.map((question, index) => (
        <fieldset key={question.key} className="space-y-5 rounded-xl border bg-card p-5">
          <legend className="sr-only">Question {index + 1}</legend>
          <div className="flex items-center justify-between">
            <p aria-hidden className="text-sm font-medium">
              Question {index + 1}
            </p>
            {quiz.questions.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove question ${index + 1}`}
                onClick={() => save({ ...quiz, questions: quiz.questions.filter(({ key }) => key !== question.key) })}
              >
                <Trash2 aria-hidden />
              </Button>
            )}
          </div>
          <QuestionFields
            autoFocus={question.key === added}
            question={question}
            errorAt={(path) => issue.at(`questions.${index}.${path}`)}
            onChange={(changed) =>
              save({ ...quiz, questions: quiz.questions.map((other) => (other.key === changed.key ? changed : other)) })
            }
          />
        </fieldset>
      ))}
      {quiz.questions.length < OWN_QUIZ_MAX_QUESTIONS && (
        <Button type="button" variant="outline" className="w-full border-dashed" onClick={addQuestion}>
          <Plus aria-hidden />
          Add question
        </Button>
      )}
      {problem && (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
      <Button type="submit" disabled={create.isPending}>
        {create.isPending ? "Saving…" : "Save quiz"}
      </Button>
    </form>
  );
}
