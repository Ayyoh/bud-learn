import { BATTLE_QUESTIONS, type BattlePlayer, rankOf } from "@budlearn/contracts";
import { Check, X } from "lucide-react";
import type { ReactNode } from "react";
import { Avatar, Banner, RankEmblem } from "@/features/look";
import { cn } from "@/lib/utils";

interface FaceOffProps {
  me: ReactNode;
  opponent: ReactNode;
  action?: ReactNode;
  /** Nobody to face yet, so phones show the student alone with the button below. */
  isAlone?: boolean;
}

/** Two cards facing each other, the student always on the left, with room for a button between them. */
export function FaceOff({ me, opponent, action, isAlone = false }: FaceOffProps) {
  return (
    <div className={cn("grid items-center gap-2.5 sm:grid-cols-[1fr_auto_1fr] sm:gap-6", isAlone ? "max-sm:gap-3" : "grid-cols-[1fr_auto_1fr]")}>
      {me}
      <div className={cn("flex flex-col items-center gap-3", isAlone && "max-sm:w-full")}>
        <span aria-hidden className={cn("text-lg font-semibold text-muted-foreground sm:text-2xl", isAlone && "max-sm:hidden")}>
          VS
        </span>
        {action}
      </div>
      {opponent}
    </div>
  );
}

const card = "relative flex w-full min-w-0 flex-col overflow-hidden rounded-2xl border bg-card";
const tall = "h-60";

interface FighterProps {
  /** Without MMR when they keep their rank to themselves. */
  player: Pick<BattlePlayer, "name" | "look" | "pictures"> & { mmr: number | null };
  isMe?: boolean;
  /** Lower, to leave room for a question. */
  compact?: boolean;
  /** How it goes for them, once the battle has begun. */
  score?: Pick<BattlePlayer, "points" | "marks" | "answered">;
  className?: string;
}

/** A student with their picture in front of their banner. */
export function Fighter({ player: { name, look, pictures, mmr }, isMe = false, compact = false, score, className }: FighterProps) {
  return (
    <div className={cn(card, !compact && tall, className)}>
      <div className={cn("relative flex flex-1 items-center justify-center", compact && "pt-9 pb-3")}>
        <Banner banner={look.banner} picture={pictures.banner} className="absolute inset-0" />
        {isMe && <span className="absolute top-2 left-2 rounded-full bg-card px-2 py-0.5 text-xs font-medium">You</span>}
        {score?.answered && (
          <span role="status" className="absolute top-2 right-2 flex items-center gap-1 rounded-full bg-card px-2 py-0.5 text-xs font-medium">
            <Check aria-hidden className="size-3" />
            Answered
          </span>
        )}
        <Avatar
          name={name}
          border={look.border}
          picture={pictures.avatar}
          className={cn("relative ring-4 ring-card", compact ? "size-14 text-lg sm:size-16" : "size-20 text-2xl sm:size-24 sm:text-3xl")}
        />
      </div>
      <div className="relative border-t bg-card px-2 py-3 text-center">
        <p className="truncate font-medium">{name}</p>
        <p className="mt-1 flex min-h-6 flex-wrap items-center justify-center gap-x-1.5 text-xs text-muted-foreground">
          {mmr === null ? (
            "Rank hidden"
          ) : (
            <>
              <RankEmblem mmr={mmr} className="size-6" />
              <span className="tabular-nums">
                {rankOf(mmr).name} · {mmr.toLocaleString()}
              </span>
            </>
          )}
        </p>
        {score && <Score {...score} />}
      </div>
    </div>
  );
}

interface EmptyFighterProps {
  label: string;
  /** Below the label. */
  note?: string;
  isSearching?: boolean;
  compact?: boolean;
  /** Phones get only the words, and those only during a search. */
  wordsOnPhones?: boolean;
  className?: string;
}

/** Where the opponent will be. */
export function EmptyFighter({ label, note, isSearching = false, compact = false, wordsOnPhones = false, className }: EmptyFighterProps) {
  return (
    <div
      className={cn(
        card,
        "border-dashed",
        compact ? "self-stretch" : tall,
        wordsOnPhones && (isSearching ? "max-sm:h-auto max-sm:border-0 max-sm:bg-transparent" : "max-sm:hidden"),
        className,
      )}
    >
      <div className={cn("flex flex-1 items-center justify-center bg-muted/50", wordsOnPhones && "max-sm:hidden")}>
        <span
          aria-hidden
          className={cn(
            "flex size-20 items-center justify-center rounded-full bg-muted text-4xl font-semibold text-muted-foreground sm:size-24",
            isSearching && "motion-safe:animate-pulse",
          )}
        >
          ?
        </span>
      </div>
      <div className={cn("border-t px-2 py-3 text-center", wordsOnPhones && "max-sm:border-0 max-sm:py-0")}>
        <p role={isSearching ? "status" : undefined} className="truncate font-medium text-muted-foreground">
          {label}
        </p>
        {/* As high as a rank, so both cards line up. */}
        <p className="mt-1 h-6 text-xs leading-6 text-muted-foreground tabular-nums">{note}</p>
      </div>
    </div>
  );
}

function Score({ points, marks }: Pick<BattlePlayer, "points" | "marks">) {
  return (
    <>
      <p className="mt-1 text-2xl font-semibold tabular-nums">
        {points} <span className="sr-only">points</span>
      </p>
      <p className="sr-only">
        {marks.filter(Boolean).length} right of {marks.length} answered
      </p>
      <span aria-hidden className="mt-1.5 flex justify-center gap-1">
        {Array.from({ length: BATTLE_QUESTIONS }, (_, index) => (
          <span
            key={index}
            className={cn(
              "flex size-3.5 items-center justify-center rounded-full bg-muted sm:size-4",
              marks[index] === true && "bg-primary text-primary-foreground",
              marks[index] === false && "border border-destructive bg-transparent text-destructive",
            )}
          >
            {marks[index] === true && <Check className="size-2.5" strokeWidth={4} />}
            {marks[index] === false && <X className="size-2.5" strokeWidth={4} />}
          </span>
        ))}
      </span>
    </>
  );
}
