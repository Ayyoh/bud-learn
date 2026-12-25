import { ApiError } from "@budlearn/api-client";
import type { AttemptDetail, QuizDetail } from "@budlearn/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Trash2 } from "lucide-react";
import { useState } from "react";
import { ConfirmDelete } from "@/components/confirm-delete";
import { Loading, LoadError } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { type Draft, loadDraft, newDraft, saveDraft } from "@/features/quizzes/draft";
import { difficultyLabels, questionsLabel } from "@/features/quizzes/labels";
import { attemptQuery, quizQuery, quizzesQuery, weakTopicsQuery } from "@/features/quizzes/queries";
import { QuizRunner } from "@/features/quizzes/quiz-runner";
import { SetProgress } from "@/features/study/set-progress";
import { Unavailable } from "@/features/study/unavailable";
import { api } from "@/lib/api";

export const Route = createFileRoute("/_app/quizzes/$id")({ component: QuizPage });

function QuizPage() {
  const { id } = Route.useParams();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const { data: quiz, error, refetch } = useQuery(quizQuery(id));
  const remove = useMutation({
    mutationFn: () => api.deleteQuiz(id),
    onSuccess: async () => {
      saveDraft(id, null);
      await navigate({ to: "/quizzes" });
      queryClient.removeQueries({ queryKey: quizQuery(id).queryKey });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: quizzesQuery.queryKey }),
        queryClient.invalidateQueries({ queryKey: weakTopicsQuery.queryKey }),
      ]);
    },
  });

  if (!quiz) {
    if (error instanceof ApiError && error.status === 404) {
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
        <h1 className="text-2xl font-semibold tracking-tight wrap-anywhere">{quiz.title}</h1>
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
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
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
    queryClient.setQueryData(attemptQuery(attempt.id).queryKey, attempt);
    void queryClient.invalidateQueries({ queryKey: quizzesQuery.queryKey });
    void queryClient.invalidateQueries({ queryKey: weakTopicsQuery.queryKey });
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
      {!quiz.own && <p className="mt-10 text-xs text-muted-foreground">Written by AI. Check important facts.</p>}
    </>
  );
}
