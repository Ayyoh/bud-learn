import { ApiError } from "@budlearn/api-client";
import { idSchema } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Loading, LoadError } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { documentQuery } from "@/features/documents/queries";
import { subjectsQuery } from "@/features/subjects/queries";
import { Chat } from "@/features/tutor/chat";
import { conversationQuery } from "@/features/tutor/queries";

const idOrNothing = (value: unknown) => idSchema.safeParse(value).data;

interface TutorSearch {
  chat?: string | undefined;
  topic?: string | undefined;
  document?: string | undefined;
}

export const Route = createFileRoute("/_app/tutor")({
  /** `chat` opens a conversation; `topic` and `document` say what a new one is about. */
  validateSearch: (search: Record<string, unknown>): TutorSearch => ({
    chat: idOrNothing(search.chat),
    topic: idOrNothing(search.topic),
    document: idOrNothing(search.document),
  }),
  component: TutorPage,
});

function TutorPage() {
  const { chat, topic, document } = Route.useSearch();
  const navigate = Route.useNavigate();

  // A new chat gets its id up front, so putting it in the address doesn't interrupt the first reply.
  const [draftId, setDraftId] = useState(() => crypto.randomUUID() as string);
  const [previousChat, setPreviousChat] = useState(chat);
  if (chat !== previousChat) {
    setPreviousChat(chat);
    if (!chat) setDraftId(crypto.randomUUID());
  }

  if (chat && chat !== draftId) return <SavedChat key={chat} id={chat} />;
  return (
    <Chat
      key={draftId}
      id={draftId}
      initialMessages={[]}
      topicId={topic}
      documentId={document}
      intro={<Intro topicId={topic} documentId={document} />}
      onStart={() => void navigate({ search: { chat: draftId, topic, document }, replace: true })}
    />
  );
}

function SavedChat({ id }: { id: string }) {
  const { data, error, refetch } = useQuery(conversationQuery(id));
  if (data) return <Chat id={id} initialMessages={data.messages} intro={null} />;
  if (error instanceof ApiError && error.status === 404) {
    return (
      <div className="py-16 text-center">
        <h1 className="font-medium">This chat isn't available</h1>
        <p className="mt-1 mb-6 text-sm text-muted-foreground">It may have been deleted, or never got started.</p>
        <Button asChild>
          <Link to="/tutor">Start a new chat</Link>
        </Button>
      </div>
    );
  }
  if (error) return <LoadError message="Couldn't load this chat." onRetry={() => void refetch()} />;
  return <Loading label="Loading chat…" />;
}

function Intro({ topicId, documentId = "" }: { topicId?: string | undefined; documentId?: string | undefined }) {
  const { data: document } = useQuery({ ...documentQuery(documentId), enabled: !!documentId });
  const { data: subjects = [] } = useQuery({ ...subjectsQuery, enabled: !!topicId });
  const topic = subjects.flatMap(({ topics }) => topics).find(({ id }) => id === topicId);
  return (
    <div className="my-auto pb-8 text-center">
      <h1 className="text-2xl font-semibold tracking-tight wrap-anywhere">
        {document
          ? `Ask about ${document.name}`
          : topic
            ? `Let's study ${topic.name}`
            : "What are you learning?"}
      </h1>
      <p className="mx-auto mt-2 max-w-md text-muted-foreground">
        {document
          ? "Answers come from your document first, with the passages they're based on."
          : "Ask a question, or share a problem you're stuck on. We'll work through it together."}
      </p>
    </div>
  );
}
