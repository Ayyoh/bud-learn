import type { Conversation } from "@budlearn/contracts";
import { Link } from "@tanstack/react-router";

interface ConversationLinksProps {
  conversations: Conversation[];
  onNavigate?: (() => void) | undefined;
}

export function ConversationLinks({ conversations, onNavigate }: ConversationLinksProps) {
  return (
    <ul className="space-y-0.5">
      {conversations.map(({ id, title, topic }) => (
        <li key={id}>
          <Link
            to="/tutor"
            search={{ chat: id }}
            {...(onNavigate && { onClick: onNavigate })}
            className="block rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            activeProps={{ className: "bg-accent text-foreground" }}
          >
            <span className="block truncate">{title}</span>
            {topic && <span className="block truncate text-xs text-muted-foreground">{topic.name}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
