import { createFileRoute } from "@tanstack/react-router";
import { MessagesPage } from "@/features/messages";
import { PersonWindow } from "@/features/profile";

export const Route = createFileRoute("/_app/messages/")({ component: Page });

function Page() {
  return <MessagesPage profile={(opened, onClose) => <PersonWindow username={opened} onClose={onClose} />} />;
}
