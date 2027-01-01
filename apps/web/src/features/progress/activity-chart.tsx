import type { Progress } from "@budlearn/contracts";
import { type KeyboardEvent, useState } from "react";
import { formatDay } from "@/lib/days";
import { plural } from "@/lib/text";
import { cn } from "@/lib/utils";

type Day = Progress["days"][number];

const totalOf = ({ answers, reviews, messages }: Day) => answers + reviews + messages;
const describe = ({ answers, reviews, messages }: Day) =>
  [
    answers > 0 && plural(answers, "question answered", "questions answered"),
    reviews > 0 && plural(reviews, "card reviewed", "cards reviewed"),
    messages > 0 && plural(messages, "tutor message"),
  ]
    .filter(Boolean)
    .join(", ") || "No study";

/** One column a day. The line above it reads out whichever day is pointed at, or picked with the arrow keys. */
export function ActivityChart({ days }: { days: Day[] }) {
  const [picked, setPicked] = useState<number | null>(null);
  const most = Math.max(1, ...days.map(totalOf));
  const day = picked === null ? undefined : days[picked];
  const [first, last] = [days[0], days.at(-1)];
  if (!first || !last) return null;

  function handleKeyDown(event: KeyboardEvent) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    setPicked((current) => Math.min(days.length - 1, Math.max(0, (current ?? days.length) + step)));
  }

  return (
    <div className="rounded-xl border bg-card p-4">
      <p role="status" className="min-h-10 text-sm sm:min-h-5">
        {day ? (
          <>
            <span className="font-medium">{describe(day)}</span>
            <span className="text-muted-foreground"> · {formatDay(day.date, { month: "short", day: "numeric" })}</span>
          </>
        ) : (
          <span className="text-muted-foreground">Questions, cards and tutor messages each day</span>
        )}
      </p>
      <div
        role="group"
        tabIndex={0}
        aria-label="Study activity by day. Use the left and right arrow keys to read each day."
        onKeyDown={handleKeyDown}
        onBlur={() => setPicked(null)}
        onPointerLeave={() => setPicked(null)}
        className="mt-4 flex h-32 rounded-sm wide:h-52 border-b outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {days.map((entry, index) => (
          <div
            key={entry.date}
            onPointerEnter={() => setPicked(index)}
            onPointerDown={() => setPicked(index)}
            className="flex h-full flex-1 items-end justify-center px-px"
          >
            <div
              data-day={entry.date}
              style={{ height: `${(totalOf(entry) / most) * 100}%` }}
              className={cn(
                "w-full max-w-6 rounded-t-sm bg-foreground transition-opacity",
                totalOf(entry) > 0 && "min-h-1",
                picked !== null && picked !== index && "opacity-40",
              )}
            />
          </div>
        ))}
      </div>
      <div aria-hidden className="mt-2 flex justify-between text-xs text-muted-foreground">
        <span>{formatDay(first.date, { month: "short", day: "numeric" })}</span>
        <span>Today</span>
      </div>
      <details className="mt-3 text-sm">
        <summary className="w-fit cursor-pointer text-xs text-muted-foreground hover:text-foreground">Show as a table</summary>
        <table className="mt-3 w-full text-left text-xs">
          <thead className="text-muted-foreground">
            <tr>
              {["Day", "Questions", "Cards", "Messages"].map((name) => (
                <th key={name} scope="col" className="py-1 font-normal">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {days
              .filter((entry) => totalOf(entry) > 0)
              .toReversed()
              .map(({ date, answers, reviews, messages }) => (
                <tr key={date} className="border-t">
                  <th scope="row" className="py-1.5 font-normal">
                    {formatDay(date, { month: "short", day: "numeric" })}
                  </th>
                  <td>{answers}</td>
                  <td>{reviews}</td>
                  <td>{messages}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
