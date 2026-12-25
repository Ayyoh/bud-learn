import type { Statistics } from "@budlearn/contracts";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Loading, LoadError } from "@/components/query-state";
import { StatTiles } from "@/components/stat-tiles";
import { Avatar } from "@/features/auth/avatar";
import { currentUserQuery } from "@/features/auth/current-user";
import { statisticsQuery } from "@/features/profile/queries";
import { ScoreBar } from "@/features/profile/score-bar";

export const Route = createFileRoute("/_app/profile")({ component: ProfilePage });

function ProfilePage() {
  const { data: user } = useSuspenseQuery(currentUserQuery);
  const { data: statistics, isError, refetch } = useQuery(statisticsQuery);
  if (!user) return null;
  return (
    <>
      <div className="flex items-center gap-4">
        <Avatar name={user.name} className="size-14 text-lg" />
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight wrap-anywhere">{user.name}</h1>
          <p className="text-sm text-muted-foreground wrap-anywhere">
            {user.email} · Joined {new Date(user.createdAt).toLocaleDateString(undefined, { month: "long", year: "numeric" })}
          </p>
        </div>
      </div>
      {statistics ? (
        <StatisticsView statistics={statistics} />
      ) : isError ? (
        <LoadError message="Couldn't load your statistics." onRetry={() => void refetch()} />
      ) : (
        <Loading label="Loading statistics…" />
      )}
    </>
  );
}

function StatisticsView({ statistics }: { statistics: Statistics }) {
  const { subjects, quizzes, flashcards, documentCount, conversationCount } = statistics;
  return (
    <>
      <div className="mt-8">
        <StatTiles
          label="Overview"
          tiles={[
            ["Subjects", subjects.length],
            ["Topics", subjects.reduce((total, { topicCount }) => total + topicCount, 0)],
            ["Documents", documentCount],
            ["Tutor chats", conversationCount],
          ]}
        />
      </div>
      <Section title="Quizzes" link={<Link to="/quizzes">See quizzes</Link>}>
        <StatTiles
          label="Quizzes"
          tiles={[
            ["Average score", percent(quizzes.averageScore)],
            ["Best score", percent(quizzes.bestScore)],
            ["Times taken", quizzes.attemptCount],
            ["Quizzes", quizzes.count],
          ]}
        />
        {quizzes.recent.length > 0 && (
          <>
            <h3 className="mt-6 mb-3 text-sm text-muted-foreground">Latest results</h3>
            <ul className="divide-y overflow-hidden rounded-xl border bg-card">
              {quizzes.recent.map(({ attemptId, title, score, completedAt }) => (
                <li key={attemptId}>
                  <Link to="/quizzes/results/$id" params={{ id: attemptId }} className={row}>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{title}</span>
                      <span className="block text-xs text-muted-foreground">
                        {new Date(completedAt).toLocaleDateString(undefined, { dateStyle: "medium" })}
                      </span>
                    </span>
                    <ScoreBar score={score} />
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </Section>
      <Section title="Flashcards" link={<Link to="/flashcards">See flashcards</Link>}>
        <StatTiles
          label="Flashcards"
          tiles={[
            ["Remembered", percent(flashcards.rememberedPercent)],
            ["Reviews", flashcards.reviewCount],
            ["Cards you know", `${flashcards.knownCount} of ${flashcards.cardCount}`],
            ["Decks", flashcards.deckCount],
          ]}
        />
        {flashcards.reviewCount > 0 && (
          <p className="mt-3 text-xs text-muted-foreground">A card counts as known if you remembered it the last time you saw it.</p>
        )}
      </Section>
      <Section title="Subjects" link={<Link to="/subjects">See subjects</Link>}>
        {subjects.length > 0 ? (
          <ul className="divide-y overflow-hidden rounded-xl border bg-card">
            {subjects.map(({ id, name, topicCount, averageScore }) => (
              <li key={id}>
                <Link to="/subjects/$id" params={{ id }} className={row}>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {topicCount} {topicCount === 1 ? "topic" : "topics"}
                    </span>
                  </span>
                  {averageScore === null ? (
                    <span className="text-right text-sm text-muted-foreground">No quizzes yet</span>
                  ) : (
                    <span>
                      <span className="sr-only">Average quiz score: </span>
                      <ScoreBar score={averageScore} />
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed px-6 py-10 text-center text-sm text-muted-foreground">No subjects yet</p>
        )}
      </Section>
    </>
  );
}

const row =
  "grid grid-cols-2 items-center gap-4 px-4 py-3 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset";

/** A dash, not zero, when there is nothing to work a score out from. */
const percent = (value: number | null) => (value === null ? "–" : `${value}%`);

function Section({ title, link, children }: { title: string; link: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-12">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="font-medium">{title}</h2>
        <span className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">{link}</span>
      </div>
      {children}
    </section>
  );
}
