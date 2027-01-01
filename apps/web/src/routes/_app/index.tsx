import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Layers, MessageCircle } from "lucide-react";
import { EmptyNote } from "@/components/empty-note";
import { LoadError, Loading } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { currentUserQuery } from "@/features/auth";
import { decksQuery } from "@/features/flashcards";
import { calendarQuery, TaskList } from "@/features/planner";
import { BudGreeting, TodayRewards } from "@/features/rewards";
import { ConversationLinks, conversationsQuery } from "@/features/tutor";
import { localToday } from "@/lib/days";

const RECENT_COUNT = 5;

export const Route = createFileRoute("/_app/")({ component: Home });

function Home() {
  const { data: user } = useSuspenseQuery(currentUserQuery);
  const { data: conversations, isError, refetch } = useQuery(conversationsQuery);
  const { data: decks = [] } = useQuery(decksQuery);
  const today = localToday();
  const { data: calendar } = useQuery(calendarQuery(today, today));
  const due = decks.reduce((total, { dueCount }) => total + dueCount, 0);
  return (
    <div data-wide>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight wrap-anywhere">Hi, {user?.name}</h1>
          <p className="mt-2 mb-6 text-muted-foreground">Your buddy for smarter learning.</p>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="lg">
              <Link to="/tutor">
                <MessageCircle aria-hidden />
                Ask your tutor
              </Link>
            </Button>
            {due > 0 && (
              <Button asChild size="lg" variant="outline">
                <Link to="/flashcards/review">
                  <Layers aria-hidden />
                  Review {due} {due === 1 ? "card" : "cards"}
                </Link>
              </Button>
            )}
          </div>
        </div>
        <BudGreeting />
      </div>
      {/* Side by side when there is room: today's rewards, then what to do next. */}
      <div className="items-start gap-x-8 wide:grid wide:grid-cols-2">
        <div>
          <TodayRewards />
        </div>
        <div className="wide:*:first:mt-8">
          {calendar && calendar.tasks.length > 0 && (
            <section className="mt-12">
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h2 className="font-medium">Today's plan</h2>
                <Link to="/planner" className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                  See the calendar
                </Link>
              </div>
              <TaskList tasks={calendar.tasks} schedules={calendar.schedules} />
            </section>
          )}
          <section className="mt-12">
            <h2 className="mb-3 font-medium">Pick up where you left off</h2>
            {conversations ? (
              conversations.length > 0 ? (
                <div className="rounded-xl border p-2">
                  <ConversationLinks conversations={conversations.slice(0, RECENT_COUNT)} />
                </div>
              ) : (
                <EmptyNote>Your chats with the tutor will appear here.</EmptyNote>
              )
            ) : isError ? (
              <LoadError message="Couldn't load your chats." onRetry={() => void refetch()} />
            ) : (
              <Loading label="Loading chats…" />
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
