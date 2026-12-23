import { DAILY_MINUTES, type Plan, type PlanSettings, planSettingsSchema } from "@budlearn/contracts";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Choices } from "@/features/study/choices";
import { formatDay } from "@/lib/days";
import { useMakePlan } from "./use-make-plan";

/** Monday first. June 1, 2026 is a Monday, which gives each day its name in the student's language. */
const weekdays = [1, 2, 3, 4, 5, 6, 0].map((value, index) => ({
  value,
  label: formatDay(`2026-06-0${index + 1}`, { weekday: "short" }),
}));
const minuteChoices = DAILY_MINUTES.map((value) => ({ value, label: `${value} min` }));
const defaults: PlanSettings = { goal: "", minutesPerDay: 30, weekdays: [1, 2, 3, 4, 5] };

interface PlanFormProps {
  initial?: PlanSettings | undefined;
  onMade?: (plan: Plan) => void;
  onCancel?: () => void;
}

export function PlanForm({ initial = defaults, onMade, onCancel }: PlanFormProps) {
  const [goal, setGoal] = useState(initial.goal);
  const [minutes, setMinutes] = useState(initial.minutesPerDay);
  const [days, setDays] = useState(initial.weekdays);
  const [invalid, setInvalid] = useState<string>();
  const make = useMakePlan();

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = planSettingsSchema.safeParse({ goal, minutesPerDay: minutes, weekdays: days });
    setInvalid(parsed.error?.issues[0]?.message);
    if (parsed.success) make.mutate(parsed.data, { onSuccess: (plan) => onMade?.(plan) });
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="max-w-xl space-y-6 rounded-xl border bg-card p-5">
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
          Leave this empty to plan from your topics alone.
        </p>
      </div>
      <Choices
        legend="Time each day"
        name="minutes"
        options={minuteChoices}
        selected={[minutes]}
        onChange={([value]) => value && setMinutes(value)}
      />
      <Choices legend="Study days" name="weekdays" options={weekdays} selected={days} onChange={setDays} multiple />
      {(invalid || make.isError) && (
        <p role="alert" className="text-sm text-destructive">
          {invalid ?? make.error?.message}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={make.isPending}>
          {make.isPending ? "Making your plan…" : "Make my plan"}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
