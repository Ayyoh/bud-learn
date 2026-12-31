import type { StudySession } from "@budlearn/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Check } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/features/look";
import { api } from "@/lib/api";
import { formatTime, timeZone } from "@/lib/days";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";

const CHECK_MS = 30_000;
const FACES_SHOWN = 6;

/** When a session starts, such as "Fri, Jan 1, 3:00 PM". */
export const sessionTime = (iso: string) => `${new Date(iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}, ${formatTime(iso)}`;

function useNow() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), CHECK_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** A time to study together. Saying yes puts a reminder in the student's planner. */
export function SessionCard({ messageId, session: { title, startsAt, minutes, coming, isComing }, className }: { messageId: string; session: StudySession; className?: string }) {
  const queryClient = useQueryClient();
  const now = useNow();
  const start = Date.parse(startsAt);
  const isOver = now >= start + minutes * 60_000;
  const join = useMutation({
    mutationFn: (next: boolean) => api.joinSession(messageId, next, timeZone()),
    onSettled: () => Promise.all([["messages"], ["calendar"], ["reminders"]].map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  });
  return (
    <div className={cn("rounded-2xl border bg-background p-3.5", className)}>
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
          <CalendarClock aria-hidden className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">Study session{isOver ? " · Over" : now >= start && " · Now"}</p>
          <p className="text-sm font-medium wrap-anywhere">{title}</p>
          <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
            <time dateTime={startsAt}>{sessionTime(startsAt)}</time> · {minutes} min
          </p>
        </div>
      </div>
      {coming.length > 0 && (
        <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground" title={coming.map(({ name }) => name).join(", ")}>
          <span aria-hidden className="flex -space-x-1.5">
            {coming.slice(0, FACES_SHOWN).map(({ username, name, border, avatar }) => (
              <Avatar key={username} name={name} border={border} picture={avatar} className="size-6 text-[0.625rem] ring-2 ring-background" />
            ))}
          </span>
          {coming.length} {isOver ? "said yes" : "coming"}
          <span className="sr-only">: {coming.map(({ name }) => name).join(", ")}</span>
        </div>
      )}
      {!isOver && (
        <Button size="sm" variant={isComing ? "outline" : "default"} className="mt-3 w-full" aria-pressed={isComing} disabled={join.isPending} onClick={() => join.mutate(!isComing)}>
          {isComing && <Check aria-hidden />}
          I'm coming
        </Button>
      )}
      {isComing && !isOver && <p className="mt-2 text-xs text-muted-foreground">There is a reminder in your planner.</p>}
      {join.isError && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {errorMessage(join.error, "That didn't work. Try again.")}
        </p>
      )}
    </div>
  );
}
