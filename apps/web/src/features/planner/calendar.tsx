import { type Calendar as CalendarData, type Note, weekdayOf } from "@budlearn/contracts";
import { formatDay } from "@/lib/days";
import { plural } from "@/lib/text";
import { cn } from "@/lib/utils";
import { scheduleColor } from "./colors";
import { barsFor, type Month, monthOf, weeksOf } from "./month";
import { type DateRange, useDateDrag } from "./use-date-drag";

const LANES_SHOWN = 2;

interface CalendarProps {
  month: Month;
  today: string;
  data: CalendarData | undefined;
  selected: string;
  onSelect: (day: string) => void;
  /** The days being picked. Set for as long as drag mode is on. */
  range: DateRange | null;
  onRangeChange: (range: DateRange) => void;
  /** The drag has ended. */
  onPicked: () => void;
}

export function Calendar({ month, today, data, selected, onSelect, range, onRangeChange, onPicked }: CalendarProps) {
  const { holding, dragging, isDragClick, onPointerDown } = useDateDrag(range, onRangeChange, onPicked);
  const weeks = weeksOf(month);
  const { schedules = [], tasks = [], notes = [] } = data ?? {};

  return (
    <div
      role="group"
      aria-label={formatDay(`${month}-01`, { month: "long", year: "numeric" })}
      aria-describedby="calendar-help"
      onPointerDown={onPointerDown}
      // A long press on a phone would open its menu.
      onContextMenu={(event) => (holding || range) && event.preventDefault()}
      className={cn(
        "overflow-hidden rounded-xl border bg-card select-none [-webkit-touch-callout:none]",
        range && "cursor-crosshair touch-none ring-2 ring-ring",
      )}
    >
      <div aria-hidden className="grid grid-cols-7 border-b text-center text-xs text-muted-foreground">
        {weeks[0]?.map((day) => (
          <span key={day} className="py-2">
            {formatDay(day, { weekday: "short" })}
          </span>
        ))}
      </div>
      {weeks.map((week) => {
        const bars = barsFor(week, schedules);
        return (
          <div key={week[0]} className="relative grid grid-cols-7 not-last:border-b">
            {week.map((day, column) => {
              const dayTasks = tasks.filter(({ date }) => date === day);
              const dayNotes = notes.filter(({ date }) => date === day);
              const covering = bars.filter(({ from, to }) => from <= column && to >= column);
              const hidden = covering.filter(({ lane }) => lane >= LANES_SHOWN).length;
              const picked = range !== null && day >= range.start && day <= range.end;
              return (
                <button
                  key={day}
                  type="button"
                  data-date={day}
                  aria-current={day === today ? "date" : undefined}
                  aria-pressed={range ? picked : day === selected}
                  aria-label={[
                    formatDay(day, { weekday: "long", month: "long", day: "numeric" }),
                    ...covering.map(({ schedule }) => schedule.title),
                    dayTasks.length > 0 && plural(dayTasks.length, "step"),
                    dayNotes.length > 0 && plural(dayNotes.length, "note"),
                  ]
                    .filter(Boolean)
                    .join(", ")}
                  onClick={(event) => {
                    if (!isDragClick(event)) onSelect(day);
                  }}
                  className={cn(
                    "relative flex h-20 flex-col overflow-hidden border-border p-1 text-left outline-none not-nth-[7n]:border-r focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset sm:h-26 sm:p-1.5 wide:h-[clamp(6.5rem,12dvh,9rem)]",
                    !range && "hover:bg-accent/50",
                    [0, 6].includes(weekdayOf(day)) && "bg-muted/30",
                    !range && day === selected && "bg-accent",
                    picked && "bg-foreground/15",
                  )}
                >
                  {holding === day && <span aria-hidden className="absolute inset-0 animate-hold bg-foreground/20" />}
                  <span className="relative flex w-full items-center justify-between">
                    <span
                      className={cn(
                        "grid size-6 place-items-center rounded-full text-xs tabular-nums",
                        monthOf(day) !== month && "text-muted-foreground/60",
                        day === today && "bg-primary font-medium text-primary-foreground",
                      )}
                    >
                      {Number(day.slice(8))}
                    </span>
                    {dayTasks.length > 0 && (
                      <span className="hidden text-[0.6875rem] text-muted-foreground tabular-nums sm:block">
                        {dayTasks.filter(({ done }) => done).length}/{dayTasks.length}
                      </span>
                    )}
                  </span>
                  <span className="relative mt-auto flex w-full min-w-0 items-end gap-1">
                    <NoteChips notes={dayNotes} />
                    {hidden > 0 && <span className="shrink-0 text-[0.6875rem] text-muted-foreground">+{hidden}</span>}
                  </span>
                </button>
              );
            })}
            {/* Drawn over the days, so a schedule reads as one piece. Clicks go through to the day underneath. */}
            <div
              aria-hidden
              className={cn(
                "pointer-events-none absolute inset-x-0 top-8 grid auto-rows-[0.375rem] grid-cols-7 gap-y-0.5 transition-opacity sm:top-9 sm:auto-rows-[1.125rem]",
                dragging && "opacity-50",
              )}
            >
              {bars
                .filter(({ lane }) => lane < LANES_SHOWN)
                .map(({ schedule, lane, from, to }) => (
                  <span
                    key={schedule.id}
                    style={{ gridColumn: `${from + 1} / ${to + 2}`, gridRow: lane + 1 }}
                    className={cn(
                      "min-w-0 truncate px-1.5 text-[0.6875rem] leading-[1.125rem] font-medium text-black",
                      scheduleColor(schedule.color),
                      week[from] === schedule.startDate && "ml-1 rounded-l-full",
                      week[to] === schedule.endDate && "mr-1 rounded-r-full",
                    )}
                  >
                    <span className="hidden sm:inline">{schedule.title}</span>
                  </span>
                ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function NoteChips({ notes }: { notes: Note[] }) {
  const [first] = notes;
  if (!first) return null;
  return (
    <span className="flex min-w-0 flex-1 items-center gap-1">
      <span className="size-2 shrink-0 bg-yellow-300 sm:hidden" />
      <span className="hidden min-w-0 -rotate-1 truncate rounded-xs bg-yellow-200 px-1 text-[0.6875rem] leading-4 text-black shadow-sm sm:block">
        {first.time && `${first.time} `}
        {first.text}
      </span>
      {notes.length > 1 && (
        <span className="shrink-0 text-[0.6875rem] text-muted-foreground">+{notes.length - 1}</span>
      )}
    </span>
  );
}
