import { createFileRoute } from "@tanstack/react-router";
import { MessagesPage } from "@/features/messages";
import { PersonWindow } from "@/features/profile";

export const Route = createFileRoute("/_app/messages/$username")({ component: Page });

function Page() {
  const username = Route.useParams().username.toLowerCase();
  return <MessagesPage chat={{ username }} profile={(opened, onClose) => <PersonWindow username={opened} onClose={onClose} />} />;
}
