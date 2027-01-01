import { type AttemptDetail, type QuizDetail, type QuizQuestion, RESPONSE_MAX_LENGTH } from "@budlearn/contracts";
import { useMutation } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Markdown } from "@/components/markdown/markdown";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { timeZone } from "@/lib/days";
import { errorMessage } from "@/lib/errors";
import { type Draft, saveDraft } from "./draft";
import { typeLabels } from "./labels";

interface QuizRunnerProps {
  quiz: QuizDetail;
  draft: Draft;
  onDraft: (draft: Draft) => void;
  onFinished: (attempt: AttemptDetail) => void;
}

/** One question at a time. Answers are checked together at the end. */
export function QuizRunner({ quiz, draft, onDraft, onFinished }: QuizRunnerProps) {
  const { questions } = quiz;
  const index = Math.min(draft.index, questions.length - 1);
  const question = questions[index];
  const [confirming, setConfirming] = useState(false);
  const heading = useRef<HTMLParagraphElement>(null);
  const moved = useRef(false);
  const submit = useMutation({
    mutationFn: () =>
      api.submitAttempt(quiz.id, {
        id: draft.attemptId,
        timeZone: timeZone(),
        answers: questions.map(({ id }) => ({ questionId: id, response: draft.responses[id] ?? "" })),
      }),
    onSuccess: (attempt) => {
      saveDraft(quiz.id, null);
      onFinished(attempt);
    },
  });

  // Tells keyboard and screen reader users that the question changed.
  useEffect(() => {
    if (moved.current) heading.current?.focus();
    moved.current = true;
  }, [index]);

  if (!question) return null;
  const unanswered = questions.filter(({ id }) => !draft.responses[id]?.trim()).length;
  const last = index === questions.length - 1;
  const goTo = (next: number) => {
    setConfirming(false);
    submit.reset();
    onDraft({ ...draft, index: next });
  };

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (submit.isPending) return;
    if (!last) return goTo(index + 1);
    if (unanswered > 0 && !confirming) return setConfirming(true);
    submit.mutate();
  }

  return (
    <form onSubmit={handleSubmit} className="mt-8">
      <div
        role="progressbar"
        aria-label="Progress"
        aria-valuemin={1}
        aria-valuemax={questions.length}
        aria-valuenow={index + 1}
        className="h-1 overflow-hidden rounded-full bg-muted"
      >
        <div
          className="h-full rounded-full bg-primary transition-[width]"
          style={{ width: `${((index + 1) / questions.length) * 100}%` }}
        />
      </div>
      <p ref={heading} tabIndex={-1} className="mt-4 text-sm text-muted-foreground outline-none">
        Question {index + 1} of {questions.length} · {typeLabels[question.type]}
      </p>
      <div id="quiz-question" className="mt-3 text-lg font-medium">
        <Markdown text={question.prompt} />
      </div>
      <div className="mt-6">
        <Response
          key={question.id}
          question={question}
          value={draft.responses[question.id] ?? ""}
          disabled={submit.isPending}
          onChange={(response) => {
            setConfirming(false);
            onDraft({ ...draft, index, responses: { ...draft.responses, [question.id]: response } });
          }}
        />
      </div>
      <div className="mt-8 flex items-center justify-between gap-2">
        <Button type="button" variant="ghost" disabled={index === 0 || submit.isPending} onClick={() => goTo(index - 1)}>
          <ArrowLeft aria-hidden />
          Back
        </Button>
        <Button type="submit" disabled={submit.isPending}>
          {submit.isPending ? "Checking…" : last ? (confirming ? "Finish anyway" : "Finish") : "Next"}
          {!last && <ArrowRight aria-hidden />}
        </Button>
      </div>
      <div role="alert" className="mt-4 text-right text-sm">
        {confirming && (
          <p className="text-muted-foreground">
            {unanswered === 1 ? "1 question has" : `${unanswered} questions have`} no answer and will count as wrong.
          </p>
        )}
        {submit.error && (
          <p className="text-destructive">
            {errorMessage(submit.error, "Couldn't send your answers. Try again.")} Your answers
            are still here.
          </p>
        )}
      </div>
    </form>
  );
}

interface ResponseProps {
  question: QuizQuestion;
  value: string;
  disabled: boolean;
  onChange: (response: string) => void;
}

function Response({ question, value, disabled, onChange }: ResponseProps) {
  if (question.options.length > 0) {
    return (
      <div role="radiogroup" aria-labelledby="quiz-question" className="space-y-2">
        {question.options.map((option) => (
          <label
            key={option}
            className="flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 transition-colors hover:bg-accent has-checked:border-primary has-checked:bg-accent has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
          >
            <input
              type="radio"
              name={question.id}
              value={option}
              checked={value === option}
              disabled={disabled}
              onChange={() => onChange(option)}
              className="size-4 shrink-0 accent-primary outline-none"
            />
            <span className="min-w-0 flex-1">
              <Markdown text={option} />
            </span>
          </label>
        ))}
      </div>
    );
  }
  const shared = {
    "aria-labelledby": "quiz-question",
    value,
    disabled,
    maxLength: RESPONSE_MAX_LENGTH,
    placeholder: "Your answer",
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
  };
  return question.type === "identification" ? (
    <Input {...shared} autoComplete="off" className="h-11" />
  ) : (
    <Textarea {...shared} className="min-h-32" />
  );
}
