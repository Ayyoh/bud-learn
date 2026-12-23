import type { Quiz } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ListChecks, Plus } from "lucide-react";
import { useState } from "react";
import { Loading, LoadError } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { difficultyLabels, questionsLabel } from "@/features/quizzes/labels";
import { OwnQuizForm } from "@/features/quizzes/own-quiz-form";
import { quizzesQuery, weakTopicsQuery } from "@/features/quizzes/queries";
import { QuizForm } from "@/features/quizzes/quiz-form";
import { type CreateMode, CreateModeChoice } from "@/features/study/create-mode";
import { focusOn, isStudySearch, validateStudySearch } from "@/features/study/search";
import { EmptyNote, rowLink, SetRowText } from "@/features/study/set-list";

export const Route = createFileRoute("/_app/quizzes/")({ validateSearch: validateStudySearch, component: QuizzesPage });

function QuizzesPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [opened, setOpened] = useState(false);
  const [mode, setMode] = useState<CreateMode>("ai");
  const openQuiz = (id: string) => void navigate({ to: "/quizzes/$id", params: { id } });
  const { data: quizzes, isError, refetch } = useQuery(quizzesQuery);
  const creating = opened || isStudySearch(search);

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Quizzes</h1>
          <p className="mt-2 text-muted-foreground">Find out what you know, and what to go over again.</p>
        </div>
        {!creating && (
          <Button onClick={() => setOpened(true)}>
            <Plus aria-hidden />
            New quiz
          </Button>
        )}
      </div>
      {creating && (
        <section aria-label="New quiz" className="mt-8">
          <CreateModeChoice mode={mode} onChange={setMode} />
          {mode === "own" ? (
            <OwnQuizForm onCreated={openQuiz} />
          ) : (
            // Following a link with another source starts the form over.
            <QuizForm key={JSON.stringify(search)} initial={search} onCreated={openQuiz} />
          )}
        </section>
      )}
      <WeakTopics />
      <section className="mt-10">
        <h2 className="mb-3 font-medium">Your quizzes</h2>
        {quizzes ? (
          quizzes.length > 0 ? (
            <ul className="divide-y overflow-hidden rounded-xl border bg-card">
              {quizzes.map((quiz) => (
                <li key={quiz.id}>
                  <Link to="/quizzes/$id" params={{ id: quiz.id }} className={rowLink}>
                    <ListChecks aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                    <SetRowText set={quiz} detail={describe(quiz)} noun="quiz" />
                    {quiz.bestScore !== null && (
                      <span className="shrink-0 text-sm tabular-nums">
                        <span className="text-xs text-muted-foreground">Best </span>
                        {quiz.bestScore}%
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyNote>No quizzes yet</EmptyNote>
          )
        ) : isError ? (
          <LoadError message="Couldn't load your quizzes." onRetry={() => void refetch()} />
        ) : (
          <Loading label="Loading quizzes…" />
        )}
      </section>
    </>
  );
}

const describe = ({ own, topic, difficulty, questionCount }: Quiz) =>
  [topic?.name, own && "Written by you", difficultyLabels[difficulty], questionsLabel(questionCount)].filter(Boolean).join(" · ");

function WeakTopics() {
  const { data: topics = [] } = useQuery(weakTopicsQuery);
  if (topics.length === 0) return null;
  return (
    <section className="mt-10">
      <h2 className="font-medium">Topics to work on</h2>
      <p className="mt-1 mb-3 text-sm text-muted-foreground">From your latest quiz answers.</p>
      <ul className="divide-y rounded-xl border bg-card">
        {topics.map(({ topic, score, concepts }) => (
          <li key={topic.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
            <span className="mr-auto min-w-0">
              <span className="block text-sm font-medium wrap-anywhere">{topic.name}</span>
              <span className="block text-xs text-muted-foreground wrap-anywhere">
                {score}% right{concepts.length > 0 && ` · Missed: ${concepts.join(", ")}`}
              </span>
            </span>
            <Button asChild variant="ghost" size="sm">
              <Link to="/tutor" search={{ topic: topic.id }} aria-label={`Study ${topic.name} with the tutor`}>
                Study
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/quizzes" search={{ topic: topic.id, focus: focusOn(concepts) }} aria-label={`Practice ${topic.name}`}>
                Practice
              </Link>
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
