import { levelOf, type ProfileCard, rankOf } from "@budlearn/contracts";
import { Camera, Coins, Flame, GraduationCap, ListChecks, type LucideIcon, Sparkles, Swords, Trophy } from "lucide-react";
import { EmptyNote } from "@/components/empty-note";
import { ScoreBar } from "@/components/score-bar";
import { StatTiles } from "@/components/stat-tiles";
import { Avatar, Banner, Bud, RankEmblem } from "@/features/look";
import { PictureButton } from "@/features/pictures";
import { Meter } from "@/features/rewards";
import { plural } from "@/lib/text";
import { cn } from "@/lib/utils";
import { ActivityCalendar } from "./activity-calendar";
import { PinnedAchievements } from "./pinned-achievements";
import { Rivals } from "./rivals";
import { Section } from "./section";

const SUBJECTS_SHOWN = 5;

/** A dash, not zero, when there is nothing to work a score out from. */
const percent = (value: number | null) => (value === null ? "–" : `${value}%`);

/** Whether there is more to show than fits beside the name. */
export const hasDetails = ({ streak, achievements, subjects, results }: ProfileCard) =>
  Boolean(streak ?? achievements ?? results) || (subjects?.length ?? 0) > 0;

interface ProfileViewProps {
  card: ProfileCard;
  own: boolean;
  /** Opens the profile of someone who is on this one. */
  onOpen: (username: string) => void;
}

/**
 * A student's profile. Parts the visitor may not see arrive as null and leave no trace. Where there is room, the details go
 * beside the header instead of below it, so that most of it is in view at once.
 */
export function ProfileView({ card, own, onOpen }: ProfileViewProps) {
  const { streak, achievements, subjects: all, results, rivals } = card;
  // Only the student is told why there are none.
  const subjects = own || all?.length ? all : null;
  return (
    <div className="@container">
      <div className={cn(hasDetails(card) && "@4xl:grid @4xl:grid-cols-[5fr_7fr] @4xl:items-start @4xl:gap-5")}>
        <div>
          <Header card={card} own={own} />
          <Highlights card={card} />
          {rivals && rivals.length > 0 && <Rivals rivals={rivals} onOpen={onOpen} />}
        </div>
        <div className="@4xl:grid @4xl:grid-cols-2 @4xl:gap-4">
          {achievements && <PinnedAchievements {...achievements} own={own} />}
          {subjects && (
            <Section title="Strongest subjects" className={cn(!streak && "col-span-full")}>
              {subjects.length > 0 ? (
                <ul className="divide-y rounded-xl border bg-card">
                  {subjects.slice(0, SUBJECTS_SHOWN).map(({ name, score }) => (
                    <li key={name} className="grid grid-cols-2 items-center gap-4 px-4 py-3 @4xl:py-2.5">
                      <span className="truncate text-sm font-medium">{name}</span>
                      <ScoreBar score={score} />
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyNote>Subjects show here after about 8 quiz answers in one of them.</EmptyNote>
              )}
            </Section>
          )}
          {streak && (
            <Section title="Activity" className={cn(!subjects && "col-span-full")}>
              <ActivityCalendar days={streak.days} />
            </Section>
          )}
          {results && (
            <Section title="Quizzes and flashcards" className="col-span-full">
              <StatTiles
                label="Quizzes and flashcards"
                tiles={[
                  ["Average score", percent(results.averageScore)],
                  ["Best score", percent(results.bestScore)],
                  ["Cards remembered", percent(results.rememberedPercent)],
                  ["Cards known", results.cardsKnown.toLocaleString()],
                ]}
              />
            </Section>
          )}
        </div>
      </div>
    </div>
  );
}

function Header({ card: { name, username, joinedAt, look, pictures, level: shownLevel, battles }, own }: { card: ProfileCard; own: boolean }) {
  const progress = shownLevel && levelOf(shownLevel.xp);
  return (
    <header className="relative overflow-hidden rounded-2xl border bg-card">
      <Banner banner={look.banner} picture={pictures.banner} className="h-32 sm:h-44 @4xl:h-28" />
      {own && (
        <PictureButton kind="banner" variant="outline" size="sm" className="absolute top-3 right-3">
          <Camera aria-hidden />
          Change banner
        </PictureButton>
      )}
      <div className="px-4 pb-5 sm:px-6">
        <div className="relative -mt-12 w-fit sm:-mt-14">
          <Avatar
            name={name}
            border={look.border}
            picture={pictures.avatar}
            className="size-24 text-3xl ring-4 ring-card sm:size-28 @4xl:size-24"
          />
          {own && (
            <PictureButton
              kind="avatar"
              variant="outline"
              size="icon-sm"
              aria-label="Change profile picture"
              title="Change profile picture"
              className="absolute right-0 bottom-0 rounded-full dark:bg-background dark:hover:bg-accent"
            />
          )}
        </div>
        <div className="mt-3 pr-28 sm:pr-36">
          <h1 className="text-2xl font-semibold tracking-tight wrap-anywhere">{name}</h1>
          <p className="text-sm text-muted-foreground">
            @{username} · Joined {new Date(joinedAt).toLocaleDateString(undefined, { month: "long", year: "numeric" })}
          </p>
          {battles && (
            <p className="mt-2 flex items-center gap-2 text-sm">
              <RankEmblem mmr={battles.mmr} className="size-9" />
              <span>
                <span className="font-medium">{rankOf(battles.mmr).name}</span>{" "}
                <span className="text-muted-foreground tabular-nums">{battles.mmr.toLocaleString()} MMR</span>
              </span>
            </p>
          )}
        </div>
        {progress && (
          <div className="mt-4 max-w-sm pr-28 sm:pr-0 @4xl:pr-28">
            <p className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
              <span className="font-medium">Level {progress.level}</span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {progress.earned.toLocaleString()} of {progress.needed.toLocaleString()} XP
              </span>
            </p>
            <Meter value={progress.earned} max={progress.needed} />
          </div>
        )}
      </div>
      {/* How Bud has grown would give a hidden level away. */}
      <Bud level={progress?.level ?? 1} mood="happy" outfits={look.outfits} className="absolute right-4 bottom-3 h-28 sm:right-8 sm:h-36" />
    </header>
  );
}

interface Highlight {
  label: string;
  value: string;
  icon: LucideIcon;
  className?: string;
  /** Also among the details, so it is left out when those are right beside it. */
  isListed?: boolean;
}

function Highlights({ card: { level, streak, subjects, results, battles, coins } }: { card: ProfileCard }) {
  const best = subjects?.[0];
  const highlights: (Highlight | null)[] = [
    streak && { label: "Current streak", value: plural(streak.current, "day"), icon: Flame, className: "text-streak" },
    streak && { label: "Longest streak", value: plural(streak.best, "day"), icon: Trophy, className: "text-coin" },
    best ? { label: "Best subject", value: best.name, icon: GraduationCap, className: "text-xp", isListed: true } : null,
    results && { label: "Quizzes finished", value: results.quizzesTaken.toLocaleString(), icon: ListChecks },
    battles && { label: "Battles won", value: battles.wins.toLocaleString(), icon: Swords },
    level && { label: "Total XP", value: level.xp.toLocaleString(), icon: Sparkles, className: "text-xp" },
    coins === null ? null : { label: "Coins", value: coins.toLocaleString(), icon: Coins, className: "text-coin" },
  ];
  const shown = highlights.filter((highlight) => highlight !== null);
  if (shown.length === 0) return null;
  return (
    <dl aria-label="Highlights" className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 @4xl:gap-2">
      {shown.map(({ label, value, icon: Icon, className, isListed }) => (
        <div key={label} className={cn("flex items-center gap-3 rounded-xl border bg-card p-4 @4xl:gap-2 @4xl:p-3", isListed && "@4xl:hidden")}>
          <Icon aria-hidden className={cn("size-5 shrink-0", className ?? "text-muted-foreground")} />
          <div className="flex min-w-0 flex-col-reverse">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-semibold wrap-anywhere tabular-nums">{value}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}
