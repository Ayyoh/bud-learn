import type { Audience } from "@budlearn/contracts";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Lock, ShoppingBag } from "lucide-react";
import { useState } from "react";
import { Modal } from "@/components/modal";
import { LoadError, Loading } from "@/components/query-state";
import { ScoreBar } from "@/components/score-bar";
import { StatTiles } from "@/components/stat-tiles";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { showWindow } from "@/lib/windows";
import { PersonWindow } from "./person-window";
import { hasDetails, ProfileView } from "./profile-view";
import { profileCardQuery, statisticsQuery } from "./queries";
import { Section } from "./section";

const viewers: { value: Audience; label: string }[] = [
  { value: "me", label: "You" },
  { value: "friends", label: "A friend" },
  { value: "everyone", label: "Anyone else" },
];

interface ProfileWindowProps {
  open: boolean;
  viewer: Audience;
  onClose: () => void;
}

/** The student's own profile over the page they are on. They can also look at it through someone else's eyes. */
export function ProfileWindow({ open, viewer: asked, onClose }: ProfileWindowProps) {
  const [opened, setOpened] = useState<string | null>(null);
  // Still shown while the window fades out.
  const [viewer, setViewer] = useState(asked);
  if (open && asked !== viewer) setViewer(asked);
  const { data: card, isError, isPlaceholderData, refetch } = useQuery({
    ...profileCardQuery(viewer),
    enabled: open,
    placeholderData: keepPreviousData,
  });
  // Until the other view has loaded, this is still the one from before.
  const own = viewer === "me" && !isPlaceholderData;
  return (
    <Modal
      title="Profile"
      open={open}
      onClose={onClose}
      size={!card || hasDetails(card) ? "xl" : "md"}
      footer={
        <>
          <ViewAs viewer={viewer} />
          {viewer === "me" ? (
            <Button asChild variant="outline" size="sm">
              <Link to="/shop">
                <ShoppingBag aria-hidden />
                Change look
              </Link>
            </Button>
          ) : (
            <Button asChild variant="outline" size="sm">
              <Link to="." search={showWindow("settings")} hash="privacy" replace resetScroll={false}>
                <Lock aria-hidden />
                Change who sees what
              </Link>
            </Button>
          )}
        </>
      }
    >
      {card ? (
        <ProfileView key={viewer} card={card} own={own} onOpen={setOpened} />
      ) : isError ? (
        <LoadError message="Couldn't load your profile." onRetry={() => void refetch()} />
      ) : (
        <Loading label="Loading your profile…" />
      )}
      {own && card && <OnlyForYou />}
      <PersonWindow username={opened} onClose={() => setOpened(null)} />
    </Modal>
  );
}

const ViewAs = ({ viewer }: { viewer: Audience }) => (
  <nav aria-label="View as" className="mr-auto flex items-center gap-1 text-sm">
    <span aria-hidden className="mr-1 text-muted-foreground max-sm:hidden">
      View as
    </span>
    {viewers.map(({ value, label }) => (
      <Link
        key={value}
        to="."
        search={showWindow("profile", value === "me" ? undefined : value)}
        replace
        resetScroll={false}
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
);

/** Never part of what others see, whatever the privacy settings say. */
function OnlyForYou() {
  const { data: statistics } = useQuery(statisticsQuery);
  if (!statistics) return null;
  const { subjects, quizzes, flashcards, documentCount } = statistics;
  return (
    <div className="@container">
      <div className="@4xl:mt-5 @4xl:grid @4xl:grid-cols-[5fr_7fr] @4xl:items-start @4xl:gap-5">
        <Section
          title="Your library"
          aside={
            <span className="flex items-center gap-1.5">
              <Lock aria-hidden className="size-3.5" />
              Only you see this
            </span>
          }
          className={cn(quizzes.recent.length === 0 && "col-span-full")}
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
        </Section>
        {quizzes.recent.length > 0 && (
          <Section title="Latest results">
            <ul className="divide-y overflow-hidden rounded-xl border bg-card">
              {quizzes.recent.map(({ attemptId, title, score, completedAt }) => (
                <li key={attemptId}>
                  <Link
                    to="/quizzes/results/$id"
                    params={{ id: attemptId }}
                    className="grid grid-cols-2 items-center gap-4 px-4 py-3 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset @4xl:py-2.5"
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
          </Section>
        )}
      </div>
    </div>
  );
}
