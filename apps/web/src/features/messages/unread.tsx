import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { MessagesSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { directChatsQuery } from "./queries";

/** Muted chats are left out. */
const useUnread = () => useQuery({ ...directChatsQuery, select: (chats) => chats.reduce((sum, { unread, muted }) => sum + (muted ? 0 : unread), 0) }).data ?? 0;

export const Count = ({ count, quiet = false, className }: { count: number; quiet?: boolean; className?: string | undefined }) => (
  <span
    className={cn(
      "flex h-4.5 min-w-4.5 shrink-0 items-center justify-center rounded-full bg-primary px-1 text-[0.625rem] font-semibold text-primary-foreground tabular-nums",
      quiet && "bg-muted text-muted-foreground",
      className,
    )}
  >
    {count > 99 ? "99+" : count}
    <span className="sr-only"> unread</span>
  </span>
);

/** How many messages wait to be read. Nothing when there are none. */
export function UnreadMessages({ className }: { className?: string }) {
  const count = useUnread();
  return count > 0 && <Count count={count} className={className} />;
}

/** Leads to the messages where the sidebar is out of view. */
export function MessagesLink({ className }: { className?: string }) {
  return (
    <Button asChild variant="ghost" size="icon" className={cn("relative", className)}>
      <Link to="/messages" aria-label="Messages">
        <MessagesSquare aria-hidden />
        <UnreadMessages className="absolute top-0 right-0 ring-2 ring-background" />
      </Link>
    </Button>
  );
}
