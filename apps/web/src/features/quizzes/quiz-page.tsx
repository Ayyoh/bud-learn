import type { AttemptDetail, QuizDetail } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Trash2 } from "lucide-react";
import { useState } from "react";
import { ConfirmDelete } from "@/components/confirm-delete";
import { LoadError, Loading } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { Unavailable } from "@/components/unavailable";
import { PageBud } from "@/features/rewards";
import { ShareButton } from "@/features/sharing";
import { difficultyLabels, SetProgress } from "@/features/study";
import { api } from "@/lib/api";
import { isNotFound } from "@/lib/errors";
import { type Draft, loadDraft, newDraft, saveDraft } from "./draft";
import { questionsLabel } from "./labels";
import { quizQuery, useDeleteQuiz, useKeepAttempt } from "./queries";
import { QuizRunner } from "./quiz-runner";

export function QuizPage({ id }: { id: string }) {
  const navigate = useNavigate();
  const { data: quiz, error, refetch } = useQuery(quizQuery(id));
  const remove = useDeleteQuiz(id, () => navigate({ to: "/quizzes" }));

  if (!quiz) {
    if (isNotFound(error)) {
      return (
        <Unavailable title="This quiz isn't available">
          <Button asChild>
            <Link to="/quizzes">See your quizzes</Link>
          </Button>
        </Unavailable>
      );
    }
    if (error) return <LoadError message="Couldn't load this quiz." onRetry={() => void refetch()} />;
    return <Loading label="Loading quiz…" />;
  }

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-3 text-muted-foreground">
        <Link to="/quizzes">
          <ArrowLeft aria-hidden />
          Quizzes
        </Link>
      </Button>
      <div className="mt-3 flex items-start justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight wrap-anywhere">
          {quiz.title}
          <PageBud small holding="pencil" />
        </h1>
        <div className="flex">
          {quiz.status === "ready" && <ShareButton item={{ type: "quiz", id }} />}
          <ConfirmDelete
            title="Delete this quiz?"
            description="Its questions and your results will be removed for good, and no longer count toward your topics to work on."
            onConfirm={() => remove.mutate()}
          >
            <Button variant="ghost" size="icon" aria-label="Delete quiz" disabled={remove.isPending}>
              <Trash2 aria-hidden />
            </Button>
          </ConfirmDelete>
        </div>
      </div>
      {remove.isError && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          Couldn't delete the quiz. Try again.
        </p>
      )}
      {quiz.status === "ready" ? (
        <ReadyQuiz key={id} quiz={quiz} />
      ) : (
        <SetProgress set={quiz} noun="quiz" retry={() => api.retryQuiz(id).then(() => refetch())} />
      )}
    </>
  );
}

function ReadyQuiz({ quiz }: { quiz: QuizDetail }) {
  const navigate = useNavigate();
  const keepAttempt = useKeepAttempt();
  const [draft, setDraft] = useState(() => loadDraft(quiz.id));
  const [running, setRunning] = useState(false);

  function updateDraft(next: Draft) {
    setDraft(next);
    saveDraft(quiz.id, next);
  }

  function start(from: Draft) {
    updateDraft(from);
    setRunning(true);
  }

  async function showResults(attempt: AttemptDetail) {
    keepAttempt(attempt);
    await navigate({ to: "/quizzes/results/$id", params: { id: attempt.id } });
  }

  if (running && draft) {
    return <QuizRunner quiz={quiz} draft={draft} onDraft={updateDraft} onFinished={(attempt) => void showResults(attempt)} />;
  }
  return (
    <>
      <p className="mt-2 text-muted-foreground">
        {[quiz.topic?.name, difficultyLabels[quiz.difficulty], questionsLabel(quiz.questionCount)].filter(Boolean).join(" · ")}
      </p>
      {quiz.coverage && <p className="mt-2 text-sm text-muted-foreground">{quiz.coverage}</p>}
      <div className="mt-6 flex flex-wrap gap-2">
        {draft && <Button onClick={() => start(draft)}>Continue</Button>}
        <Button variant={draft ? "outline" : "default"} onClick={() => start(newDraft())}>
          {draft ? "Start over" : quiz.attempts.length > 0 ? "Take it again" : "Start quiz"}
        </Button>
      </div>
      {quiz.attempts.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 font-medium">Your results</h2>
          <ul className="divide-y overflow-hidden rounded-xl border bg-card">
            {quiz.attempts.map(({ id, score, completedAt }) => (
              <li key={id}>
                <Link
                  to="/quizzes/results/$id"
                  params={{ id }}
                  className="flex justify-between gap-3 px-4 py-3 text-sm outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span>{new Date(completedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</span>
                  <span className="font-medium tabular-nums">{score}%</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!quiz.own && (
        <p className="mt-10 text-xs text-muted-foreground">
          {quiz.sharedBy ? `Shared by ${quiz.sharedBy}.` : "Written by AI."} Check important facts.
        </p>
      )}
    </>
  );
}
