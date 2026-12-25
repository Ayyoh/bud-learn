import { useQuery } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { formatDay, localNow } from "@/lib/days";
import { remindersQuery, useCalendarChange } from "./queries";

const CHECK_MS = 10_000;
const MAX_SHOWN = 3;

/** Shows reminders on any page once their time comes. One that came up while BudLearn was closed shows on the next visit. */
export function Reminders() {
  const [now, setNow] = useState(localNow);
  useEffect(() => {
    const timer = setInterval(() => setNow(localNow()), CHECK_MS);
    return () => clearInterval(timer);
  }, []);
  const { data: reminders = [] } = useQuery(remindersQuery);
  const dismiss = useCalendarChange(api.dismissReminder);
  const due = reminders.filter(({ date, time }) => `${date}T${time}` <= now);
  return (
    <div role="status" className="pointer-events-none fixed right-4 bottom-4 z-45 flex w-72 max-w-[calc(100vw-2rem)] flex-col gap-3">
      {due.slice(0, MAX_SHOWN).map(({ id, date, time, text }) => (
        <div
          key={id}
          className="pointer-events-auto animate-in rounded-xs bg-yellow-200 p-4 text-black shadow-xl fade-in slide-in-from-bottom-4"
        >
          <p className="flex items-center gap-1.5 text-xs">
            <Bell aria-hidden className="size-3.5" />
            {time}
            {date !== now.slice(0, 10) && `, ${formatDay(date, { month: "short", day: "numeric" })}`}
          </p>
          <p className="mt-1 max-h-40 overflow-y-auto text-sm font-medium wrap-anywhere whitespace-pre-wrap">{text}</p>
          <Button
            size="sm"
            className="mt-3 bg-black text-white hover:bg-black/80"
            disabled={dismiss.isPending}
            onClick={() => dismiss.mutate(id)}
          >
            Got it
          </Button>
        </div>
      ))}
    </div>
  );
}
