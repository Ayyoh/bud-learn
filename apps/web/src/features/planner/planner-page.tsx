import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LoadError, Loading } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { PageBud } from "@/features/rewards";
import { formatDay, localToday } from "@/lib/days";
import { Calendar } from "./calendar";
import { DayPanel } from "./day-panel";
import { addMonths, monthOf, weeksOf } from "./month";
import { calendarQuery } from "./queries";
import { ScheduleForm } from "./schedule-form";
import { ScheduleList } from "./schedule-list";
import type { DateRange } from "./use-date-drag";

export function PlannerPage() {
  const today = localToday();
  const [month, setMonth] = useState(() => monthOf(today));
  const [selected, setSelected] = useState(today);
  /** The days being picked for a new schedule. Drag mode is on while there are any. */
  const [range, setRange] = useState<DateRange | null>(null);
  const details = useRef<HTMLDivElement>(null);
  const days = weeksOf(month).flat();
  const { data, isError, refetch } = useQuery(calendarQuery(days[0] ?? today, days.at(-1) ?? today));

  const picking = range !== null;
  useEffect(() => {
    if (!picking) return;
    const handleKeyDown = (event: KeyboardEvent) => event.key === "Escape" && setRange(null);
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [picking]);

  /** Brings what is under the calendar into view, while keeping most of the calendar there too. */
  const showDetails = () =>
    // They only change on the next frame.
    requestAnimationFrame(() => details.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));

  const goTo = (day: string) => {
    setSelected(day);
    setMonth(monthOf(day));
  };
  function planDay(day: string) {
    setRange({ start: day, end: day });
    showDetails();
  }

  return (
    <div data-wide>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Planner
            <PageBud holding="calendar" />
          </h1>
          <p id="calendar-help" className="mt-2 text-muted-foreground">
            {picking
              ? "Drag mode: drag across the days you want, then fill in the form."
              : "Hold a day for 2 seconds, then drag across the days you want to plan."}
          </p>
        </div>
        {picking ? (
          <Button variant="outline" onClick={() => setRange(null)}>
            Leave drag mode
          </Button>
        ) : (
          <Button onClick={() => planDay(selected)}>
            <Plus aria-hidden />
            New schedule
          </Button>
        )}
      </div>

      <div className="mt-8 items-start gap-8 wide:grid wide:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
        <div>
          <div className="mb-3 flex items-center gap-1">
            <h2 aria-live="polite" className="mr-auto font-medium">
              {formatDay(`${month}-01`, { month: "long", year: "numeric" })}
            </h2>
            <Button variant="ghost" size="sm" onClick={() => goTo(today)}>
              Today
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>
              <ChevronLeft aria-hidden />
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}>
              <ChevronRight aria-hidden />
            </Button>
          </div>
          <Calendar
            month={month}
            today={today}
            data={data}
            selected={selected}
            onSelect={(day) => {
              goTo(day);
              showDetails();
            }}
            range={range}
            onRangeChange={setRange}
            onPicked={showDetails}
          />
        </div>
        <div className="max-wide:mt-8">
          <div ref={details} className="scroll-mb-72" />
          {range ? (
            <ScheduleForm
              range={range}
              onRangeChange={setRange}
              onCreated={({ start }) => {
                setRange(null);
                goTo(start);
              }}
              onCancel={() => setRange(null)}
            />
          ) : data ? (
            <div className="space-y-12">
              <DayPanel key={selected} day={selected} data={data} onPlan={() => planDay(selected)} />
              {data.schedules.length > 0 && (
                <section>
                  <h2 className="mb-3 font-medium">Schedules</h2>
                  <ScheduleList schedules={data.schedules} />
                </section>
              )}
            </div>
          ) : isError ? (
            <LoadError message="Couldn't load your calendar." onRetry={() => void refetch()} />
          ) : (
            <Loading label="Loading your calendar…" />
          )}
        </div>
      </div>
    </div>
  );
}
