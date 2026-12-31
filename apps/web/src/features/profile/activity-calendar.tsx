import { ACTIVITY_WEEKS, addDays, DAILY_GOAL_XP } from "@budlearn/contracts";
import { type KeyboardEvent, useState } from "react";
import { formatDay, localToday } from "@/lib/days";
import { plural } from "@/lib/text";
import { cn } from "@/lib/utils";

/** From nothing to a very full day. The second step is where the daily goal is reached. */
const steps = [
  { from: 0, className: "bg-muted" },
  { from: 1, className: "bg-xp/30" },
  { from: DAILY_GOAL_XP, className: "bg-xp/55" },
  { from: DAILY_GOAL_XP * 3, className: "bg-xp/80" },
  { from: DAILY_GOAL_XP * 6, className: "bg-xp" },
];
const shade = (xp: number) => steps.findLast(({ from }) => xp >= from)?.className;
const moves: Record<string, number> = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };

/** A square a day and a column a week. The line above it reads out whichever day is pointed at, or picked with the arrow keys. */
export function ActivityCalendar({ days }: { days: { date: string; xp: number }[] }) {
  const [picked, setPicked] = useState<number | null>(null);
  const today = localToday();
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  // Whole weeks from Sunday, up to today.
  const count = (ACTIVITY_WEEKS - 1) * 7 + weekday + 1;
  const first = addDays(today, 1 - count);
  const xpOn = new Map(days.map(({ date, xp }) => [date, xp]));
  const cells = Array.from({ length: count }, (_, index) => {
    const date = addDays(first, index);
    return { date, xp: xpOn.get(date) ?? 0 };
  });
  const studied = cells.filter(({ xp }) => xp > 0).length;
  const day = picked === null ? undefined : cells[picked];

  function handleKeyDown(event: KeyboardEvent) {
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    setPicked((current) => (current === null ? count - 1 : Math.min(count - 1, Math.max(0, current + move))));
  }

  return (
    <div className="rounded-xl border bg-card p-4">
      <p role="status" className="text-sm">
        {day ? (
          <>
            <span className="font-medium">{day.xp > 0 ? `${day.xp} XP` : "No study"}</span>
            <span className="text-muted-foreground"> · {formatDay(day.date, { weekday: "short", month: "short", day: "numeric" })}</span>
          </>
        ) : (
          <span className="text-muted-foreground">
            Studied on {plural(studied, "day")} in the last {ACTIVITY_WEEKS} weeks
          </span>
        )}
      </p>
      <div
        role="group"
        tabIndex={0}
        aria-label="Days studied. Use the arrow keys to read each day."
        onKeyDown={handleKeyDown}
        onBlur={() => setPicked(null)}
        onPointerLeave={() => setPicked(null)}
        style={{ gridTemplateColumns: `repeat(${ACTIVITY_WEEKS}, minmax(0, 1fr))` }}
        className="mt-3 grid max-w-md grid-flow-col grid-rows-7 rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {cells.map(({ date, xp }, index) => (
          <div key={date} onPointerEnter={() => setPicked(index)} onPointerDown={() => setPicked(index)} className="p-[1.5px]">
            <div
              data-day={date}
              className={cn("aspect-square rounded-[4px]", shade(xp), picked === index && "ring-2 ring-foreground")}
            />
          </div>
        ))}
      </div>
      <p aria-hidden className="mt-3 flex items-center gap-1 text-xs text-muted-foreground">
        <span className="mr-1">Less</span>
        {steps.map(({ from, className }) => (
          <span key={from} className={cn("size-3 rounded-[3px]", className)} />
        ))}
        <span className="ml-1">More</span>
      </p>
    </div>
  );
}
