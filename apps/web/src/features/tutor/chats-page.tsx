import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { SquarePen } from "lucide-react";
import { EmptyNote } from "@/components/empty-note";
import { LoadError, Loading } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { PageBud } from "@/features/rewards";
import { formatMoment } from "@/lib/days";
import { conversationsQuery } from "./queries";

/** Every chat with the tutor, latest first. Those about a document are on its own page. */
export function ChatsPage() {
  const { data: conversations, isError, refetch } = useQuery(conversationsQuery);
  return (
    <>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">
          Recent chats
          <PageBud holding="bubble" />
        </h1>
        <Button asChild variant="outline">
          <Link to="/tutor">
            <SquarePen aria-hidden />
            New chat
          </Link>
        </Button>
      </div>
      {conversations ? (
        conversations.length > 0 ? (
          <ul className="divide-y overflow-hidden rounded-xl border bg-card">
            {conversations.map(({ id, title, topic, updatedAt }) => (
              <li key={id}>
                <Link
                  to="/tutor"
                  search={{ chat: id }}
                  className="flex flex-col gap-x-4 gap-y-1 px-4 py-3 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset sm:flex-row sm:items-center"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{title}</span>
                    {topic && <span className="block truncate text-xs text-muted-foreground">{topic.name}</span>}
                  </span>
                  <time dateTime={updatedAt} className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {formatMoment(updatedAt)}
                  </time>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyNote>Your chats with the tutor will appear here.</EmptyNote>
        )
      ) : isError ? (
        <LoadError message="Couldn't load your chats." onRetry={() => void refetch()} />
      ) : (
        <Loading label="Loading chats…" />
      )}
    </>
  );
}
