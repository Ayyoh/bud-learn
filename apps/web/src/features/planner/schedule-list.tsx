import type { Schedule } from "@budlearn/contracts";
import { Sparkles, Trash2 } from "lucide-react";
import { ConfirmDelete } from "@/components/confirm-delete";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { formatDay, timeZone } from "@/lib/days";
import { plural } from "@/lib/text";
import { cn } from "@/lib/utils";
import { scheduleColor } from "./colors";
import { useCalendarChange } from "./queries";

const updateReasons = {
  missed: "Some steps were missed.",
  progress: "You've taken a quiz since this was planned.",
};

/** Doubles as the key to the calendar's colors. */
export function ScheduleList({ schedules }: { schedules: Schedule[] }) {
  return (
    <ul className="divide-y overflow-hidden rounded-xl border bg-card">
      {schedules.map((schedule) => (
        <ScheduleRow key={schedule.id} schedule={schedule} />
      ))}
    </ul>
  );
}

function ScheduleRow({ schedule }: { schedule: Schedule }) {
  const { id, title, startDate, endDate, color, request, taskCount, doneCount, outdated } = schedule;
  const replan = useCalendarChange(() => api.replanSchedule(id, timeZone()));
  const remove = useCalendarChange(() => api.deleteSchedule(id));
  const day = (date: string) => formatDay(date, { month: "short", day: "numeric" });
  const error = replan.error ?? remove.error;
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
      <span aria-hidden className={cn("size-4 shrink-0 rounded-full", scheduleColor(color))} />
      <div className="mr-auto min-w-0 flex-1">
        <p className="text-sm font-medium wrap-anywhere">{title}</p>
        <p className="text-xs text-muted-foreground">
          {[
            startDate === endDate ? day(startDate) : `${day(startDate)} – ${day(endDate)}`,
            request ? "Planned by AI" : "Planned by you",
            taskCount > 0 && `${doneCount} of ${plural(taskCount, "step")} done`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {outdated && <p className="mt-1 text-xs">{updateReasons[outdated]} Plan the rest again?</p>}
      </div>
      {outdated && (
        <Button size="sm" variant="outline" disabled={replan.isPending} onClick={() => replan.mutate(undefined)}>
          <Sparkles aria-hidden />
          {replan.isPending ? "Planning…" : "Update"}
        </Button>
      )}
      <ConfirmDelete
        title="Delete this schedule?"
        description={`"${title}" and all its steps will be removed from your calendar.`}
        onConfirm={() => remove.mutate(undefined)}
      >
        <Button variant="ghost" size="icon-sm" aria-label={`Delete ${title}`} title="Delete" disabled={remove.isPending}>
          <Trash2 aria-hidden />
        </Button>
      </ConfirmDelete>
      {error && (
        <p role="alert" className="w-full text-sm text-destructive">
          {error.message}
        </p>
      )}
    </li>
  );
}
