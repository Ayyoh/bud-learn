import type { Plan } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Loading, LoadError } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { PlanForm } from "@/features/planner/plan-form";
import { planQuery } from "@/features/planner/queries";
import { TaskList } from "@/features/planner/task-list";
import { useMakePlan } from "@/features/planner/use-make-plan";
import { EmptyNote } from "@/features/study/set-list";
import { formatDay } from "@/lib/days";

export const Route = createFileRoute("/_app/planner")({ component: PlannerPage });

const updateReasons = {
  finished: "Your plan has run out. Make one for the coming week?",
  missed: "Some steps were missed. Update the plan to start again from today?",
  progress: "You've taken a quiz since this plan was made. Update it to match your results?",
};

function PlannerPage() {
  const [editing, setEditing] = useState(false);
  const { data: plan, isError, refetch } = useQuery(planQuery);
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Planner</h1>
          <p className="mt-2 text-muted-foreground">What to study this week, based on your goal and results.</p>
        </div>
        {plan && !editing && (
          <Button variant="outline" onClick={() => setEditing(true)}>
            Change goal or time
          </Button>
        )}
      </div>
      <div className="mt-8">
        {plan === undefined ? (
          isError ? (
            <LoadError message="Couldn't load your plan." onRetry={() => void refetch()} />
          ) : (
            <Loading label="Loading your plan…" />
          )
        ) : plan === null ? (
          <PlanForm />
        ) : editing ? (
          <PlanForm initial={plan.settings} onMade={() => setEditing(false)} onCancel={() => setEditing(false)} />
        ) : (
          <Week plan={plan} />
        )}
      </div>
    </>
  );
}

function Week({ plan }: { plan: Plan }) {
  const { settings, today, tasks, outdated } = plan;
  const update = useMakePlan();
  const missed = tasks.filter(({ date }) => date < today);
  const days = [...new Set(tasks.map(({ date }) => date).filter((date) => date >= today))];
  return (
    <>
      {settings.goal && (
        <p className="mb-6 text-sm wrap-anywhere">
          <span className="text-muted-foreground">Goal: </span>
          {settings.goal}
        </p>
      )}
      {outdated && (
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
          <p className="text-sm">{updateReasons[outdated]}</p>
          <Button size="sm" disabled={update.isPending} onClick={() => update.mutate(settings)}>
            {update.isPending ? "Updating…" : "Update plan"}
          </Button>
          {update.isError && (
            <p role="alert" className="w-full text-sm text-destructive">
              {update.error.message}
            </p>
          )}
        </div>
      )}
      <div className="space-y-8">
        {missed.length > 0 && (
          <section>
            <h2 className="mb-3 font-medium">Missed</h2>
            <TaskList tasks={missed} />
          </section>
        )}
        {days.map((date) => (
          <section key={date}>
            <h2 className="mb-3 font-medium">
              {date === today ? "Today" : formatDay(date, { weekday: "long", month: "short", day: "numeric" })}
            </h2>
            <TaskList tasks={tasks.filter((task) => task.date === date)} />
          </section>
        ))}
        {tasks.length === 0 && <EmptyNote>Nothing is planned</EmptyNote>}
      </div>
    </>
  );
}
