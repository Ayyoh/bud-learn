import { createFileRoute } from "@tanstack/react-router";
import { FriendsPage } from "@/features/friends";
import { PersonWindow } from "@/features/profile";
import { SharedSets } from "@/features/sharing";

export const Route = createFileRoute("/_app/friends")({ component: Page });

function Page() {
  return (
    <FriendsPage shared={<SharedSets />} profile={(username, onClose) => <PersonWindow username={username} onClose={onClose} />} />
  );
}
