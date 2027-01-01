import { masteryLevel, type Progress, type TopicProgress } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { EmptyNote } from "@/components/empty-note";
import { Markdown } from "@/components/markdown/markdown";
import { LoadError, Loading } from "@/components/query-state";
import { ScoreBar } from "@/components/score-bar";
import { StatTiles } from "@/components/stat-tiles";
import { Button } from "@/components/ui/button";
import { PageBud } from "@/features/rewards";
import { focusOn } from "@/features/study";
import { plural } from "@/lib/text";
import { ActivityChart } from "./activity-chart";
import { progressQuery } from "./queries";

const levelNames = { weak: "Needs work", fair: "Getting there", strong: "Strong" };

export function ProgressPage() {
  const { data: progress, isError, refetch } = useQuery(progressQuery);
  return (
    <div data-wide>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Progress
            <PageBud holding="chart" />
          </h1>
          <p className="mt-2 text-muted-foreground">How well you know each topic, from your quizzes and flashcards.</p>
        </div>
        <Button asChild variant="outline">
          <Link to="/planner">Plan what's next</Link>
        </Button>
      </div>
      {progress ? (
        <Dashboard progress={progress} />
      ) : isError ? (
        <LoadError message="Couldn't load your progress." onRetry={() => void refetch()} />
      ) : (
        <Loading label="Loading progress…" />
      )}
    </div>
  );
}

function Dashboard({ progress }: { progress: Progress }) {
  const { days, completedTasks, topics, misunderstood, missedCards } = progress;
  const sum = (key: "answers" | "reviews") => days.reduce((total, day) => total + day[key], 0);
  const studied = days.filter(({ answers, reviews, messages }) => answers + reviews + messages > 0).length;
  return (
    // The topics stand beside everything else. The last row takes up what a long list of them leaves over.
    <div className="gap-x-8 wide:grid wide:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] wide:grid-rows-[auto_auto_1fr]">
      <section className="mt-10">
        <h2 className="mb-3 font-medium">Last {days.length} days</h2>
        <StatTiles
          label={`Last ${days.length} days`}
          tiles={[
            ["Days studied", studied],
            ["Questions answered", sum("answers")],
            ["Cards reviewed", sum("reviews")],
            ["Plan steps done, ever", completedTasks],
          ]}
        />
        <div className="mt-3">
          <ActivityChart days={days} />
        </div>
      </section>

      <section className="mt-12 wide:col-start-2 wide:row-span-3 wide:row-start-1 wide:mt-10">
        <h2 className="font-medium">Topic mastery</h2>
        <p className="mt-1 mb-3 text-sm text-muted-foreground">
          Your latest answer to each question, plus the cards you remember, which count half as much.
        </p>
        {topics.length > 0 ? (
          <ul className="@container divide-y rounded-xl border bg-card">
            {topics.map((row) => (
              <TopicRow key={row.topic.id} row={row} />
            ))}
          </ul>
        ) : (
          <EmptyNote>Topics appear here once you chat with the tutor, take a quiz or add a subject.</EmptyNote>
        )}
      </section>

      {misunderstood.length > 0 && (
        <section className="mt-12 wide:col-start-1 wide:mt-8">
          <h2 className="font-medium">Often misunderstood</h2>
          <p className="mt-1 mb-3 text-sm text-muted-foreground">Missed more than once, and not answered right since.</p>
          <ul className="divide-y rounded-xl border bg-card">
            {misunderstood.map(({ topic, concept, missed, answered }) => (
              <li key={`${topic.id}-${concept}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <span className="mr-auto min-w-0">
                  <span className="block text-sm font-medium wrap-anywhere">{concept}</span>
                  <span className="block text-xs text-muted-foreground wrap-anywhere">
                    {topic.name} · Missed {missed} of {plural(answered, "time")}
                  </span>
                </span>
                <Button asChild variant="outline" size="sm">
                  <Link to="/quizzes" search={{ topic: topic.id, focus: focusOn([concept]) }} aria-label={`Practice ${concept}`}>
                    Practice
                  </Link>
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {missedCards.length > 0 && (
        <section className="mt-12 wide:col-start-1 wide:mt-8">
          <h2 className="mb-3 font-medium">Cards you keep missing</h2>
          <ul className="divide-y rounded-xl border bg-card">
            {missedCards.map(({ id, deckId, front, missedCount, reviewCount }) => (
              <li key={id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <div className="mr-auto min-w-0 text-sm">
                  <Markdown text={front} />
                  <p className="text-xs text-muted-foreground">
                    Forgotten {missedCount} of {plural(reviewCount, "time")}
                  </p>
                </div>
                <Button asChild variant="outline" size="sm">
                  <Link to="/flashcards/$id" params={{ id: deckId }}>
                    Open deck
                  </Link>
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function TopicRow({ row: { topic, score, answered, cardsReviewed, concepts } }: { row: TopicProgress }) {
  const basis = [
    answered > 0 && plural(answered, "question"),
    cardsReviewed > 0 && plural(cardsReviewed, "card"),
  ].filter(Boolean);
  return (
    <li className="grid items-center gap-x-6 gap-y-3 px-4 py-3 @xl:grid-cols-[1fr_12rem_auto]">
      <span className="min-w-0">
        <span className="block text-sm font-medium wrap-anywhere">{topic.name}</span>
        <span className="block text-xs text-muted-foreground wrap-anywhere">
          {[topic.subjectName, ...basis].join(" · ")}
        </span>
      </span>
      {score === null ? (
        <span className="text-sm text-muted-foreground">{basis.length > 0 ? "Too few results yet" : "Not tested yet"}</span>
      ) : (
        <span>
          <ScoreBar score={score} />
          <span className="block text-xs text-muted-foreground">{levelNames[masteryLevel(score)]}</span>
        </span>
      )}
      <span className="flex gap-2">
        <Button asChild variant="ghost" size="sm">
          <Link to="/tutor" search={{ topic: topic.id }} aria-label={`Study ${topic.name} with the tutor`}>
            Study
          </Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link
            to="/quizzes"
            search={{ topic: topic.id, focus: focusOn(concepts) || undefined }}
            aria-label={`Practice ${topic.name}`}
          >
            Practice
          </Link>
        </Button>
      </span>
    </li>
  );
}
