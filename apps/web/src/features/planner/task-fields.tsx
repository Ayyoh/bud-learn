import { type PlanActivity, type PlanTask, planActivities, type TaskInput } from "@budlearn/contracts";
import { useId } from "react";
import { FormField } from "@/components/form-field";
import { NativeSelect } from "@/components/native-select";
import { Label } from "@/components/ui/label";
import { TopicSelect } from "@/features/study/topic-select";

export const activityNames: Record<PlanActivity, string> = {
  study: "Study",
  learn: "Learn with the tutor",
  quiz: "Take a quiz",
  review: "Review flashcards",
};

export const newTask = (date: string): TaskInput => ({
  date,
  time: null,
  activity: "study",
  focus: "",
  minutes: 30,
  topicId: null,
});
export const toInput = ({ date, time, activity, focus, minutes, topic }: PlanTask): TaskInput => ({
  date,
  time,
  activity,
  focus,
  minutes,
  topicId: topic?.id ?? null,
});

interface TaskFieldsProps {
  task: TaskInput;
  onChange: (task: TaskInput) => void;
  /** The days it can be on. */
  start: string;
  end: string;
}

export function TaskFields({ task, onChange, start, end }: TaskFieldsProps) {
  const id = useId();
  const change = (part: Partial<TaskInput>) => onChange({ ...task, ...part });
  return (
    <div className="grid gap-4 sm:grid-cols-6">
      <div className="sm:col-span-6">
        <FormField
          label="What to study"
          value={task.focus}
          maxLength={120}
          placeholder="Read chapter 3"
          onChange={(event) => change({ focus: event.target.value })}
        />
      </div>
      <div className="sm:col-span-2">
        <FormField
          label="Day"
          type="date"
          value={task.date}
          min={start}
          max={end}
          onChange={(event) => change({ date: event.target.value })}
        />
      </div>
      <div className="sm:col-span-2">
        <FormField
          label="Time (optional)"
          type="time"
          value={task.time ?? ""}
          onChange={(event) => change({ time: event.target.value || null })}
        />
      </div>
      <div className="sm:col-span-2">
        <FormField
          label="Minutes"
          type="number"
          inputMode="numeric"
          min={5}
          max={480}
          value={Number.isNaN(task.minutes) ? "" : task.minutes}
          onChange={(event) => change({ minutes: event.target.valueAsNumber })}
        />
      </div>
      <div className="space-y-2 sm:col-span-3">
        <Label htmlFor={id}>How</Label>
        <NativeSelect
          id={id}
          value={task.activity}
          onChange={(event) => {
            const activity = planActivities.find((name) => name === event.target.value);
            if (activity) change({ activity });
          }}
          className="w-full"
        >
          {(Object.keys(activityNames) as PlanActivity[]).map((name) => (
            <option key={name} value={name}>
              {activityNames[name]}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="sm:col-span-3">
        <TopicSelect value={task.topicId} onChange={(topicId) => change({ topicId })} />
      </div>
    </div>
  );
}
