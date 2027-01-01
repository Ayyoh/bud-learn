import { DAILY_GOAL_XP, type Rewards } from "@budlearn/contracts";
import { Check, Flame, Snowflake } from "lucide-react";
import { formatDay } from "@/lib/days";
import { cn } from "@/lib/utils";

export function StreakCard({ rewards: { streak, todayXp } }: { rewards: Rewards }) {
  const { current, week, freezes } = streak;
  const missing = DAILY_GOAL_XP - todayXp;
  return (
    <div className="flex flex-col rounded-xl border bg-card p-4">
      <div className="flex items-center gap-3">
        <span
          className={cn(
            "flex size-11 shrink-0 items-center justify-center rounded-full",
            current > 0 ? "bg-streak/12 text-streak" : "bg-muted text-muted-foreground",
          )}
        >
          <Flame aria-hidden className={cn("size-6", current > 0 && "fill-current")} />
        </span>
        <div className="mr-auto">
          <p className="text-xl font-semibold">{current > 0 ? `${current}-day streak` : "No streak yet"}</p>
          <p className="text-xs text-muted-foreground">
            {missing <= 0
              ? "Today is done. See you tomorrow!"
              : `Earn ${missing} XP today to ${current > 0 ? "keep it going" : "start one"}`}
          </p>
        </div>
        {freezes > 0 && (
          <p title="Streak freezes" className="flex items-center gap-1.5 text-sm font-medium tabular-nums">
            <Snowflake aria-hidden className="size-4 text-freeze" />
            {freezes} <span className="sr-only">{freezes === 1 ? "streak freeze" : "streak freezes"}</span>
          </p>
        )}
      </div>
      <ol aria-label="Last 7 days" className="mt-4 flex justify-between gap-1">
        {week.map(({ date, done, frozen }, index) => (
          <li key={date} className="flex w-7 min-w-0 flex-col items-center gap-1.5">
            <span
              className={cn(
                "flex aspect-square w-full items-center justify-center rounded-full border",
                done && "border-transparent bg-streak text-background",
                frozen && "border-transparent bg-freeze text-background",
                !done && !frozen && index === week.length - 1 && "border-dashed border-foreground/50",
              )}
            >
              {done && <Check aria-hidden className="size-4" strokeWidth={3} />}
              {frozen && <Snowflake aria-hidden className="size-4" />}
            </span>
            <span aria-hidden className="text-xs text-muted-foreground">
              {formatDay(date, { weekday: "narrow" })}
            </span>
            <span className="sr-only">
              {formatDay(date, { weekday: "long" })}: {done ? "studied" : frozen ? "covered by a freeze" : "not studied"}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
