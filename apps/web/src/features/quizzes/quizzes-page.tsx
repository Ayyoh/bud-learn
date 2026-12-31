import type { Quiz } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ListChecks, Plus } from "lucide-react";
import { useState } from "react";
import { EmptyNote } from "@/components/empty-note";
import { liftedRow, rowLink, rowList } from "@/components/list-row";
import { LoadError, Loading } from "@/components/query-state";
import { SortableList } from "@/components/sortable-list";
import { Button } from "@/components/ui/button";
import { PageBud } from "@/features/rewards";
import { CreateWindow, difficultyLabels, focusOn, isStudySearch, SetRowText, type StudySearch } from "@/features/study";
import { useListOrder } from "@/lib/use-list-order";
import { questionsLabel } from "./labels";
import { OwnQuizForm } from "./own-quiz-form";
import { quizzesQuery, weakTopicsQuery } from "./queries";
import { QuizForm } from "./quiz-form";

/** `search` says what to make a new quiz from, when a link asks for one. */
export function QuizzesPage({ search }: { search: StudySearch }) {
  const navigate = useNavigate();
  const [opened, setOpened] = useState(false);
  const openQuiz = (id: string) => void navigate({ to: "/quizzes/$id", params: { id } });
  const { data: quizzes, isError, refetch } = useQuery(quizzesQuery);
  const order = useListOrder("quizzes", quizzesQuery.queryKey);
  function close() {
    setOpened(false);
    // A link that opened the window did so through the address.
    if (isStudySearch(search)) void navigate({ to: "/quizzes", search: {}, replace: true });
  }

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Quizzes
            <PageBud holding="pencil" />
          </h1>
          <p className="mt-2 text-muted-foreground">Find out what you know, and what to go over again.</p>
        </div>
        <Button onClick={() => setOpened(true)}>
          <Plus aria-hidden />
          New quiz
        </Button>
      </div>
      <CreateWindow
        title="New quiz"
        open={opened || isStudySearch(search)}
        onClose={close}
        // Following a link with another source starts the form over.
        aiForm={<QuizForm key={JSON.stringify(search)} initial={search} onCreated={openQuiz} />}
        ownForm={<OwnQuizForm onCreated={openQuiz} />}
      />
      <WeakTopics />
      <section className="mt-10">
        <h2 className="mb-3 font-medium">Your quizzes</h2>
        {quizzes ? (
          quizzes.length > 0 ? (
            <SortableList label="Your quizzes" items={quizzes} nameOf={({ title }) => title} className={rowList} liftedClassName={liftedRow} {...order}>
              {(quiz) => (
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
              )}
            </SortableList>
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

const describe = ({ own, sharedBy, topic, difficulty, questionCount }: Quiz) =>
  [topic?.name, own && "Written by you", sharedBy && `From ${sharedBy}`, difficultyLabels[difficulty], questionsLabel(questionCount)].filter(Boolean).join(" · ");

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
