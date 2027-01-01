import type { Notification } from "@budlearn/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { Popover } from "radix-ui";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { friendKeys } from "@/features/friends";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useNews } from "./on-page";
import { notificationsQuery } from "./queries";
import { NotificationRow } from "./row";

/** The bell with what happened while the student was busy or away. Opening it reads everything. */
export function NotificationBell({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const { data, isError } = useQuery(notificationsQuery);
  const notifications = data ?? [];
  const unread = useNews(notifications).length;
  const markRead = useMutation({
    mutationFn: api.markNotificationsRead,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notificationsQuery.queryKey }),
  });
  useRefreshOnNews(data);

  function change(next: boolean) {
    setOpen(next);
    // On closing, so what is new still stands out while they look.
    if (!next && unread > 0) markRead.mutate();
  }

  return (
    <Popover.Root open={open} onOpenChange={change}>
      <Popover.Trigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn("relative", className)}
          aria-label={unread > 0 ? `Notifications, ${unread} new` : "Notifications"}
        >
          <Bell aria-hidden />
          {unread > 0 && (
            <span
              aria-hidden
              className="absolute top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[0.625rem] font-semibold text-primary-foreground tabular-nums ring-2 ring-background"
            >
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={8}
          collisionPadding={12}
          aria-label="Notifications"
          className="z-50 flex max-h-[min(28rem,80dvh)] w-80 max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-lg outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          <h2 className="border-b px-4 py-3 text-sm font-medium">Notifications</h2>
          {notifications.length > 0 ? (
            <ul className="divide-y overflow-y-auto overscroll-contain">
              {notifications.map((notification) => (
                <li key={notification.id}>
                  <NotificationRow notification={notification} onOpen={() => change(false)} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">
              {isError ? "Couldn't load your notifications." : "Nothing new. Finished quizzes, friends and what you reach show here."}
            </p>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Brings open pages up to date when something new comes in. */
function useRefreshOnNews(notifications: Notification[] | undefined) {
  const queryClient = useQueryClient();
  /** Undefined until they have loaded, which is no news. */
  const newest = notifications && (notifications[0]?.id ?? null);
  const known = useRef(newest);
  useEffect(() => {
    const before = known.current;
    known.current = newest;
    if (before === undefined || newest === before) return;
    const mine = JSON.stringify(notificationsQuery.queryKey);
    for (const queryKey of friendKeys) {
      if (JSON.stringify(queryKey) !== mine) void queryClient.invalidateQueries({ queryKey });
    }
  }, [newest, queryClient]);
}
