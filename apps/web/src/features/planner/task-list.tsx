import type { PlanActivity, PlanTask } from "@budlearn/contracts";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useTickTask } from "./queries";

const activityNames: Record<PlanActivity, string> = { learn: "Learn", quiz: "Quiz", review: "Review" };

export function TaskList({ tasks }: { tasks: PlanTask[] }) {
  const tick = useTickTask();
  return (
    <>
      <ul className="divide-y rounded-xl border bg-card">
        {tasks.map((task) => (
          <li key={task.id} className="flex items-center gap-3 px-4 py-3">
            <input
              type="checkbox"
              id={task.id}
              checked={task.done}
              onChange={(event) => tick.mutate({ id: task.id, done: event.target.checked })}
              className="size-4 shrink-0 cursor-pointer accent-primary"
            />
            <label htmlFor={task.id} className="mr-auto min-w-0 cursor-pointer">
              <span className={cn("block text-sm font-medium wrap-anywhere", task.done && "text-muted-foreground line-through")}>
                {activityNames[task.activity]}: {task.focus}
              </span>
              <span className="block text-xs text-muted-foreground wrap-anywhere">
                {[`${task.minutes} min`, task.topic?.name, task.reason].filter(Boolean).join(" · ")}
              </span>
            </label>
            {!task.done && <StartButton task={task} />}
          </li>
        ))}
      </ul>
      {tick.isError && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          Couldn't save that. Try again.
        </p>
      )}
    </>
  );
}

function StartButton({ task: { activity, topic, focus } }: { task: PlanTask }) {
  const label = `Start ${activityNames[activity]}: ${focus}`;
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
