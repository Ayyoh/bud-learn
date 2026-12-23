import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { MessageCircle } from "lucide-react";
import { Loading, LoadError } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { currentUserQuery } from "@/features/auth/current-user";
import { ConversationLinks } from "@/features/tutor/conversation-links";
import { conversationsQuery } from "@/features/tutor/queries";

const RECENT_COUNT = 5;

export const Route = createFileRoute("/_app/")({ component: Home });

function Home() {
  const { data: user } = useSuspenseQuery(currentUserQuery);
  const { data: conversations, isError, refetch } = useQuery(conversationsQuery);
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight wrap-anywhere">Hi, {user?.name}</h1>
      <p className="mt-2 mb-6 text-muted-foreground">Your buddy for smarter learning.</p>
      <Button asChild size="lg">
        <Link to="/tutor">
          <MessageCircle aria-hidden />
          Ask your tutor
        </Link>
      </Button>
      <section className="mt-12">
        <h2 className="mb-3 font-medium">Pick up where you left off</h2>
        {conversations ? (
          conversations.length > 0 ? (
            <div className="rounded-xl border p-2">
              <ConversationLinks conversations={conversations.slice(0, RECENT_COUNT)} />
            </div>
          ) : (
            <p className="rounded-xl border border-dashed px-6 py-12 text-center text-sm text-muted-foreground">
              Your chats with the tutor will appear here.
            </p>
          )
        ) : isError ? (
          <LoadError message="Couldn't load your chats." onRetry={() => void refetch()} />
        ) : (
          <Loading label="Loading chats…" />
        )}
      </section>
    </>
  );
}
