import { type TaskInput, taskInputSchema } from "@budlearn/contracts";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { useCalendarChange } from "./queries";
import { TaskFields } from "./task-fields";

interface TaskFormProps {
  initial: TaskInput;
  start: string;
  end: string;
  save: (task: TaskInput) => Promise<unknown>;
  onClose: () => void;
}

/** Adds or edits one step. */
export function TaskForm({ initial, start, end, save, onClose }: TaskFormProps) {
  const [task, setTask] = useState(initial);
  const [invalid, setInvalid] = useState<string>();
  const change = useCalendarChange(save);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = taskInputSchema.safeParse(task);
    setInvalid(parsed.error?.issues[0]?.message);
    if (parsed.success) change.mutate(parsed.data, { onSuccess: onClose });
  }
  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-4 rounded-xl border bg-card p-4">
      <TaskFields task={task} onChange={setTask} start={start} end={end} />
      {(invalid || change.isError) && (
        <p role="alert" className="text-sm text-destructive">
          {invalid ?? change.error?.message}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={change.isPending}>
          {change.isPending ? "Saving…" : "Save step"}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
