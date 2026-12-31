import { createFileRoute } from "@tanstack/react-router";
import { FriendSuggestionsPage } from "@/features/friends";
import { PersonWindow } from "@/features/profile";

export const Route = createFileRoute("/_app/friend-suggestions")({ component: Page });

function Page() {
  return <FriendSuggestionsPage profile={(username, onClose) => <PersonWindow username={username} onClose={onClose} />} />;
}
