import { DAILY_GOAL_XP, type Rewards } from "@budlearn/contracts";
import { Check, Flame } from "lucide-react";
import { formatDay } from "@/lib/days";
import { cn } from "@/lib/utils";

export function StreakCard({ rewards: { streak, todayXp } }: { rewards: Rewards }) {
  const { current, week } = streak;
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
        <div>
          <p className="text-xl font-semibold">{current > 0 ? `${current}-day streak` : "No streak yet"}</p>
          <p className="text-xs text-muted-foreground">
            {missing <= 0
              ? "Today is done. See you tomorrow!"
              : `Earn ${missing} XP today to ${current > 0 ? "keep it going" : "start one"}`}
          </p>
        </div>
      </div>
      <ol aria-label="Last 7 days" className="mt-4 flex justify-between gap-1">
        {week.map(({ date, done }, index) => (
          <li key={date} className="flex flex-col items-center gap-1.5">
            <span
              className={cn(
                "flex size-7 items-center justify-center rounded-full border",
                done && "border-transparent bg-streak text-background",
                !done && index === week.length - 1 && "border-dashed border-foreground/50",
              )}
            >
              {done && <Check aria-hidden className="size-4" strokeWidth={3} />}
            </span>
            <span aria-hidden className="text-xs text-muted-foreground">
              {formatDay(date, { weekday: "narrow" })}
            </span>
            <span className="sr-only">
              {formatDay(date, { weekday: "long" })}: {done ? "studied" : "not studied"}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
