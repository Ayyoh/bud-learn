import { idSchema } from "@budlearn/contracts";
import { createFileRoute } from "@tanstack/react-router";
import { TutorPage } from "@/features/tutor";

const idOrNothing = (value: unknown) => idSchema.safeParse(value).data;

export const Route = createFileRoute("/_app/tutor")({
  validateSearch: (search: Record<string, unknown>): { chat?: string | undefined; topic?: string | undefined } => ({
    chat: idOrNothing(search.chat),
    topic: idOrNothing(search.topic),
  }),
  component: Page,
});

function Page() {
  const { chat, topic } = Route.useSearch();
  return <TutorPage chat={chat} topic={topic} />;
}
