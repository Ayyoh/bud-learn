import {
  AI_SCHEDULE_MAX_DAYS,
  type CreateSchedule,
  createScheduleSchema,
  DAILY_MINUTES,
  daysBetween,
  SCHEDULE_MAX_TASKS,
  type TaskInput,
} from "@budlearn/contracts";
import { Plus, X } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Choices } from "@/components/choices";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { timeZone } from "@/lib/days";
import { plural } from "@/lib/text";
import { useCalendarChange } from "./queries";
import { newTask, TaskFields } from "./task-fields";
import type { DateRange } from "./use-date-drag";

const minuteChoices = DAILY_MINUTES.map((value) => ({ value, label: `${value} min` }));

interface ScheduleFormProps {
  range: DateRange;
  onRangeChange: (range: DateRange) => void;
  onCreated: (range: DateRange) => void;
  onCancel: () => void;
}

/** Fills the picked days, by AI or by the student. The days can still be changed here or on the calendar. */
export function ScheduleForm({ range, onRangeChange, onCreated, onCancel }: ScheduleFormProps) {
  const { start, end } = range;
  const [by, setBy] = useState<CreateSchedule["by"]>("ai");
  const [goal, setGoal] = useState("");
  const [minutesPerDay, setMinutesPerDay] = useState<(typeof DAILY_MINUTES)[number]>(30);
  const [title, setTitle] = useState("");
  const [steps, setSteps] = useState<{ key: string; task: TaskInput }[]>([]);
  const [invalid, setInvalid] = useState<string>();
  const create = useCalendarChange(api.createSchedule);
  const length = daysBetween(start, end).length;

  /** Steps stay on the picked days when those change. */
  const onPickedDays = (task: TaskInput) => ({
    ...task,
    date: task.date < start ? start : task.date > end ? end : task.date,
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const dates = { startDate: start, endDate: end };
    const parsed = createScheduleSchema.safeParse(
      by === "ai"
        ? { by, ...dates, goal, minutesPerDay, timeZone: timeZone() }
        : { by, ...dates, title, tasks: steps.map(({ task }) => onPickedDays(task)) },
    );
    const issue = parsed.error?.issues[0];
    const step = issue?.path[0] === "tasks" && typeof issue.path[1] === "number" ? `Step ${issue.path[1] + 1}: ` : "";
    setInvalid(issue && step + issue.message);
    if (parsed.success) create.mutate(parsed.data, { onSuccess: () => onCreated(range) });
  }

  return (
    <form noValidate aria-label="New schedule" onSubmit={handleSubmit} className="space-y-6 rounded-xl border bg-card p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-medium">New schedule</h2>
        <p role="status" className="text-sm text-muted-foreground">
          {length > 0 && plural(length, "day")}
        </p>
      </div>
      <div className="grid gap-4 sm:max-w-md sm:grid-cols-2">
        <FormField
          label="First day"
          type="date"
          value={start}
          onChange={({ target: { value } }) => value && onRangeChange({ start: value, end: end < value ? value : end })}
        />
        <FormField
          label="Last day"
          type="date"
          value={end}
          min={start}
          onChange={({ target: { value } }) => value && onRangeChange({ start: start > value ? value : start, end: value })}
        />
      </div>
      <Choices
        legend="Who plans it?"
        name="planned-by"
        options={[
          { value: "ai", label: "Let AI plan it" },
          { value: "own", label: "Plan it myself" },
        ]}
        selected={[by]}
        onChange={([value]) => {
          if (value) setBy(value);
          setInvalid(undefined);
          create.reset();
        }}
      />
      {by === "ai" ? (
        <>
          <div className="space-y-2">
            <Label htmlFor="goal">What are you working toward?</Label>
            <Textarea
              id="goal"
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
              placeholder="Pass my biology exam on March 3"
              aria-describedby="goal-note"
            />
            <p id="goal-note" className="text-sm text-muted-foreground">
              Leave this empty to plan from your topics alone. AI can plan up to {AI_SCHEDULE_MAX_DAYS} days at a time.
            </p>
          </div>
          <Choices
            legend="Time each day"
            name="minutes"
            options={minuteChoices}
            selected={[minutesPerDay]}
            onChange={([value]) => value && setMinutesPerDay(value)}
          />
        </>
      ) : (
        <>
          <FormField
            label="Title"
            value={title}
            maxLength={80}
            placeholder="Biology exam week"
            onChange={(event) => setTitle(event.target.value)}
          />
          {steps.length > 0 && (
            <ol className="space-y-4">
              {steps.map(({ key, task }, index) => (
                <li key={key} aria-label={`Step ${index + 1}`} className="rounded-lg border p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-sm font-medium">Step {index + 1}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove step ${index + 1}`}
                      onClick={() => setSteps(steps.filter((step) => step.key !== key))}
                    >
                      <X aria-hidden />
                    </Button>
                  </div>
                  <TaskFields
                    task={onPickedDays(task)}
                    start={start}
                    end={end}
                    onChange={(changed) => setSteps(steps.map((step) => (step.key === key ? { key, task: changed } : step)))}
                  />
                </li>
              ))}
            </ol>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={steps.length >= SCHEDULE_MAX_TASKS}
            onClick={() => setSteps([...steps, { key: crypto.randomUUID(), task: newTask(steps.at(-1)?.task.date ?? start) }])}
          >
            <Plus aria-hidden />
            Add step
          </Button>
        </>
      )}
      {(invalid || create.isError) && (
        <p role="alert" className="text-sm text-destructive">
          {invalid ?? create.error?.message}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={create.isPending}>
          {by === "ai" ? (create.isPending ? "Planning…" : "Plan with AI") : create.isPending ? "Saving…" : "Save schedule"}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
