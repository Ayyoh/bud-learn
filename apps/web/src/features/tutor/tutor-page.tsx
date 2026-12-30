import { useQuery } from "@tanstack/react-query";
import { Link, Navigate, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { LoadError, Loading } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { Unavailable } from "@/components/unavailable";
import { BudHug } from "@/features/rewards";
import { subjectsQuery } from "@/features/subjects";
import { isNotFound } from "@/lib/errors";
import { Chat } from "./chat";
import { conversationQuery, topicConversationQuery } from "./queries";

interface TutorPageProps {
  /** Opens a conversation. */
  chat?: string | undefined;
  /** Continues the latest conversation about a topic, or files a new one under it. */
  topic?: string | undefined;
}

export function TutorPage({ chat, topic }: TutorPageProps) {
  const navigate = useNavigate();

  // A new chat gets its id up front, so putting it in the address doesn't interrupt the first reply.
  const [draftId, setDraftId] = useState(() => crypto.randomUUID() as string);
  const [previousChat, setPreviousChat] = useState(chat);
  if (chat !== previousChat) {
    setPreviousChat(chat);
    if (!chat) setDraftId(crypto.randomUUID());
  }

  const finding = !chat && !!topic;
  const existing = useQuery({ ...topicConversationQuery(topic ?? ""), enabled: finding });

  if (chat && chat !== draftId) return <SavedChat key={chat} id={chat} />;
  if (finding) {
    if (existing.isFetching) return <Loading label="Loading chat…" />;
    if (existing.isError) return <LoadError message="Couldn't load this chat." onRetry={() => void existing.refetch()} />;
    if (existing.data) return <Navigate to="/tutor" search={{ chat: existing.data.id }} replace />;
  }
  return (
    <Chat
      key={draftId}
      id={draftId}
      initialMessages={[]}
      topicId={topic}
      intro={<Intro topicId={topic} />}
      onStart={() => void navigate({ to: "/tutor", search: { chat: draftId, topic }, replace: true })}
    />
  );
}

function SavedChat({ id }: { id: string }) {
  const { data, error, refetch } = useQuery(conversationQuery(id));
  if (data) return <Chat id={id} initialMessages={data.messages} intro={null} />;
  if (isNotFound(error)) {
    return (
      <Unavailable title="This chat isn't available" reason="It may have been deleted, or never got started.">
        <Button asChild>
          <Link to="/tutor">Start a new chat</Link>
        </Button>
      </Unavailable>
    );
  }
  if (error) return <LoadError message="Couldn't load this chat." onRetry={() => void refetch()} />;
  return <Loading label="Loading chat…" />;
}

function Intro({ topicId }: { topicId?: string | undefined }) {
  const { data: subjects = [] } = useQuery({ ...subjectsQuery, enabled: !!topicId });
  const topic = subjects.flatMap(({ topics }) => topics).find(({ id }) => id === topicId);
  return (
    <div className="my-auto pb-8 text-center">
      <h1 className="px-8 text-2xl font-semibold tracking-tight wrap-anywhere sm:text-3xl">
        <BudHug>{topic ? `Let's study ${topic.name}` : "What are you learning?"}</BudHug>
      </h1>
      <p className="mx-auto mt-2 max-w-md text-muted-foreground">
        Ask a question, or share a problem you're stuck on. We'll work through it together.
      </p>
    </div>
  );
}
