import { createFileRoute } from "@tanstack/react-router";
import { MessagesPage } from "@/features/messages";
import { PersonWindow } from "@/features/profile";

export const Route = createFileRoute("/_app/messages/group/$id")({ component: Page });

function Page() {
  const { id: groupId } = Route.useParams();
  return <MessagesPage chat={{ groupId }} profile={(opened, onClose) => <PersonWindow username={opened} onClose={onClose} />} />;
}
