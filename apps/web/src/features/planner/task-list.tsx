import type { PlanTask, Schedule } from "@budlearn/contracts";
import { Link } from "@tanstack/react-router";
import { Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { scheduleColor } from "./colors";
import { useCalendarChange, useTickTask } from "./queries";
import { toInput } from "./task-fields";
import { TaskForm } from "./task-form";

const activityNames = { learn: "Learn: ", quiz: "Quiz: ", review: "Review: ", study: "" };

interface TaskListProps {
  tasks: PlanTask[];
  schedules: Schedule[];
  /** Lets steps be changed and deleted, not only ticked off. */
  editable?: boolean;
}

export function TaskList({ tasks, schedules, editable }: TaskListProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const tick = useTickTask();
  const remove = useCalendarChange(api.deleteTask);
  return (
    <>
      <ul className="divide-y overflow-hidden rounded-xl border bg-card">
        {tasks.map((task) => {
          const schedule = schedules.find(({ id }) => id === task.scheduleId);
          const name = activityNames[task.activity] + task.focus;
          if (schedule && editing === task.id) {
            return (
              <li key={task.id} className="p-2">
                <TaskForm
                  initial={toInput(task)}
                  start={schedule.startDate}
                  end={schedule.endDate}
                  save={(input) => api.editTask(task.id, input)}
                  onClose={() => setEditing(null)}
                />
              </li>
            );
          }
          return (
            <li key={task.id} className="relative flex items-center gap-3 py-3 pr-3 pl-5">
              {schedule && (
                <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1.5", scheduleColor(schedule.color))} />
              )}
              <input
                type="checkbox"
                id={task.id}
                checked={task.done}
                onChange={(event) => tick.mutate({ id: task.id, done: event.target.checked })}
                className="size-4 shrink-0 cursor-pointer accent-primary"
              />
              <label htmlFor={task.id} className="mr-auto min-w-0 cursor-pointer">
                <span className={cn("block text-sm font-medium wrap-anywhere", task.done && "text-muted-foreground line-through")}>
                  {name}
                </span>
                <span className="block text-xs text-muted-foreground wrap-anywhere">
                  {[task.time, `${task.minutes} min`, task.topic?.name, task.reason].filter(Boolean).join(" · ")}
                </span>
              </label>
              {!task.done && <StartButton task={task} name={name} />}
              {editable && (
                <span className="flex shrink-0">
                  <Button variant="ghost" size="icon-sm" aria-label={`Edit ${name}`} title="Edit" onClick={() => setEditing(task.id)}>
                    <Pencil aria-hidden />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Delete ${name}`}
                    title="Delete"
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(task.id)}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {(tick.isError || remove.isError) && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          Couldn't save that. Try again.
        </p>
      )}
    </>
  );
}

function StartButton({ task: { activity, topic, focus }, name }: { task: PlanTask; name: string }) {
  if (activity === "study") return null;
  const label = `Start ${name}`;
  return (
    <Button asChild variant="outline" size="sm">
      {activity === "review" ? (
        <Link to="/flashcards/review" aria-label={label}>
          Start
        </Link>
      ) : activity === "quiz" ? (
        <Link to="/quizzes" search={{ topic: topic?.id, focus }} aria-label={label}>
          Start
        </Link>
      ) : (
        <Link to="/tutor" search={{ topic: topic?.id }} aria-label={label}>
          Start
        </Link>
      )}
    </Button>
  );
}
