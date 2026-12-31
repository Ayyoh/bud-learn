import { addDays, planSessionSchema, SESSION_MINUTES, SESSION_REMINDER_MINUTES } from "@budlearn/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useId, useState } from "react";
import { FormField } from "@/components/form-field";
import { NativeSelect } from "@/components/native-select";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { localToday, timeZone } from "@/lib/days";
import { errorMessage } from "@/lib/errors";
import { useFirstIssue } from "@/lib/forms";
import { directChatsQuery } from "./queries";

/** Suggests a time to study together to a group. */
export function PlanSession({ groupId, onPlanned }: { groupId: string; onPlanned: () => void }) {
  const queryClient = useQueryClient();
  const lengthId = useId();
  // The same for every try, so pressing twice plans one.
  const [id] = useState(() => crypto.randomUUID());
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(() => addDays(localToday(), 1));
  const [time, setTime] = useState("16:00");
  const [minutes, setMinutes] = useState<number>(60);
  const issue = useFirstIssue();
  const plan = useMutation({
    mutationFn: (session: Parameters<typeof api.planSession>[1]) => api.planSession(groupId, session),
    onSuccess: async () => {
      onPlanned();
      await Promise.all([directChatsQuery.queryKey, ["calendar"], ["reminders"]].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (plan.isPending) return;
    const start = new Date(`${date}T${time}`);
    const parsed = planSessionSchema.safeParse({ id, title, minutes, timeZone: timeZone(), startsAt: Number.isNaN(start.getTime()) ? "" : start.toISOString() });
    issue.show(parsed.error);
    if (parsed.success) plan.mutate(parsed.data);
  }
  const problem = (issue.at("startsAt") && "Choose a day and a time.") ?? (plan.error && errorMessage(plan.error, "Couldn't plan it. Try again."));
  return (
    <form ref={issue.form} noValidate aria-label="Plan a study session" onSubmit={handleSubmit} className="space-y-5">
      <FormField autoFocus label="What will you study?" placeholder="For example, Chapter 7" maxLength={120} value={title} error={issue.at("title")} onChange={(event) => setTitle(event.target.value)} />
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label="Day" type="date" min={localToday()} value={date} onChange={(event) => setDate(event.target.value)} />
        <FormField label="Time" type="time" value={time} onChange={(event) => setTime(event.target.value)} />
        <div className="space-y-2">
          <Label htmlFor={lengthId}>How long</Label>
          <NativeSelect id={lengthId} className="w-full" value={minutes} onChange={(event) => setMinutes(Number(event.target.value))}>
            {SESSION_MINUTES.map((value) => (
              <option key={value} value={value}>
                {value} minutes
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        Everyone who says they're coming gets a reminder in their planner, {SESSION_REMINDER_MINUTES} minutes before it starts. You get one too.
      </p>
      {problem && (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
      <Button type="submit" disabled={plan.isPending}>
        {plan.isPending ? "Planning…" : "Send to the group"}
      </Button>
    </form>
  );
}
