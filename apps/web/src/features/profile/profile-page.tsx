import type { Audience } from "@budlearn/contracts";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Lock, ShoppingBag } from "lucide-react";
import { LoadError, Loading } from "@/components/query-state";
import { ScoreBar } from "@/components/score-bar";
import { StatTiles } from "@/components/stat-tiles";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ProfileView } from "./profile-view";
import { profileCardQuery, statisticsQuery } from "./queries";
import { Section } from "./section";

const viewers: { value: Audience; label: string }[] = [
  { value: "me", label: "You" },
  { value: "friends", label: "A friend" },
  { value: "everyone", label: "Anyone else" },
];

/** The student's own profile, which they can also look at through someone else's eyes. */
export function ProfilePage({ viewer }: { viewer: Audience }) {
  const { data: card, isError, isPlaceholderData, refetch } = useQuery({
    ...profileCardQuery(viewer),
    placeholderData: keepPreviousData,
  });
  // Until the other view has loaded, this is still the one from before.
  const own = viewer === "me" && !isPlaceholderData;
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="View as" className="flex items-center gap-1 text-sm">
          <span aria-hidden className="mr-1 text-muted-foreground">
            View as
          </span>
          {viewers.map(({ value, label }) => (
            <Link
              key={value}
              to="/profile"
              search={{ as: value === "me" ? undefined : value }}
              replace
              aria-current={viewer === value ? "true" : undefined}
              className={cn(
                "rounded-full px-3 py-1.5 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50",
                viewer === value ? "bg-accent font-medium" : "text-muted-foreground",
              )}
            >
              {label}
            </Link>
          ))}
        </nav>
        {viewer === "me" ? (
          <Button asChild variant="outline" size="sm">
            <Link to="/shop">
              <ShoppingBag aria-hidden />
              Change look
            </Link>
          </Button>
        ) : (
          <Button asChild variant="outline" size="sm">
            <Link to="/settings" hash="privacy">
              <Lock aria-hidden />
              Change who sees what
            </Link>
          </Button>
        )}
      </div>
      {card ? (
        <ProfileView key={viewer} card={card} own={own} />
      ) : isError ? (
        <LoadError message="Couldn't load your profile." onRetry={() => void refetch()} />
      ) : (
        <Loading label="Loading your profile…" />
      )}
      {own && card && <OnlyForYou />}
    </>
  );
}

/** Never part of what others see, whatever the privacy settings say. */
function OnlyForYou() {
  const { data: statistics } = useQuery(statisticsQuery);
  if (!statistics) return null;
  const { subjects, quizzes, flashcards, documentCount } = statistics;
  return (
    <Section
      title="Your library"
      aside={
        <span className="flex items-center gap-1.5">
          <Lock aria-hidden className="size-3.5" />
          Only you see this
        </span>
      }
    >
      <StatTiles
        label="Your library"
        tiles={[
          ["Subjects", subjects.length],
          ["Documents", documentCount],
          ["Quizzes", quizzes.count],
          ["Decks", flashcards.deckCount],
        ]}
      />
      {quizzes.recent.length > 0 && (
        <>
          <h3 className="mt-6 mb-3 text-sm text-muted-foreground">Latest results</h3>
          <ul className="divide-y overflow-hidden rounded-xl border bg-card">
            {quizzes.recent.map(({ attemptId, title, score, completedAt }) => (
              <li key={attemptId}>
                <Link
                  to="/quizzes/results/$id"
                  params={{ id: attemptId }}
                  className="grid grid-cols-2 items-center gap-4 px-4 py-3 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
                >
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
  );
}
