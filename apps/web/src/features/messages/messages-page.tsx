import type { ChatTarget } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { MessagesSquare, UsersRound } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { liveFriendsQuery } from "@/features/friends";
import { GroupWindow, NewGroupWindow } from "@/features/groups";
import { PageBud } from "@/features/rewards";
import { cn } from "@/lib/utils";
import { Chat } from "./chat";
import { ChatList } from "./chat-list";
import { GroupSets } from "./group-sets";
import { directChatsQuery, keyOf } from "./queries";

interface MessagesPageProps {
  /** The chat that is open. */
  chat?: ChatTarget;
  /** The window with someone's profile, from another feature. It is closed while `username` is null. */
  profile: (username: string | null, onClose: () => void) => ReactNode;
}

/** Everyone the student writes with, next to one of the chats. On a phone there is room for one of the two. */
export function MessagesPage({ chat, profile }: MessagesPageProps) {
  const navigate = useNavigate();
  const [opened, setOpened] = useState<string | null>(null);
  const [isMaking, setIsMaking] = useState(false);
  const [showsGroup, setShowsGroup] = useState(false);
  const chats = useQuery(directChatsQuery);
  const friends = useQuery(liveFriendsQuery);
  const username = chat && "username" in chat ? chat.username : null;
  const groupId = chat && "groupId" in chat ? chat.groupId : null;
  // The same object for as long as the same chat is open.
  const to = useMemo<ChatTarget | null>(() => (groupId ? { groupId } : username ? { username } : null), [groupId, username]);
  return (
    // Exactly as high as the screen, below the bar that phones have at the top, so the chat scrolls and not the page.
    <div data-full className="h-[calc(100dvh-3.8125rem)] min-h-96 md:h-dvh md:p-3">
      {to && <h1 className="sr-only md:hidden">Messages</h1>}
      <div className="grid h-full overflow-hidden bg-card md:grid-cols-[17rem_1fr] md:rounded-xl md:border lg:grid-cols-[20rem_1fr]">
        <div className={cn("flex min-h-0 flex-col md:border-r", to && "max-md:hidden")}>
          <div className="flex shrink-0 items-center justify-between gap-3 px-4 pt-5 pb-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              Messages
              <PageBud holding="bubble" />
            </h1>
            <Button variant="outline" size="icon-sm" aria-haspopup="dialog" aria-label="New group" title="New group" onClick={() => setIsMaking(true)}>
              <UsersRound aria-hidden />
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <ChatList chats={chats} friends={friends} />
          </div>
        </div>
        <div className={cn("min-h-0 min-w-0", !to && "max-md:hidden")}>
          {to ? (
            <Chat key={keyOf(to)} to={to} hasBack onOpenDetails={() => ("groupId" in to ? setShowsGroup(true) : setOpened(to.username))} />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-sm text-muted-foreground">
              <MessagesSquare aria-hidden className="size-8" />
              Choose a friend or group to read or write messages.
            </div>
          )}
        </div>
      </div>
      <NewGroupWindow
        open={isMaking}
        onClose={() => setIsMaking(false)}
        onMade={(id) => {
          setIsMaking(false);
          void navigate({ to: "/messages/group/$id", params: { id } });
        }}
      />
      {groupId && (
        <GroupWindow
          key={groupId}
          id={groupId}
          open={showsGroup}
          onClose={() => setShowsGroup(false)}
          onLeft={() => {
            setShowsGroup(false);
            void navigate({ to: "/messages" });
          }}
          onOpenPerson={setOpened}
          sets={<GroupSets groupId={groupId} />}
        />
      )}
      {profile(opened, () => setOpened(null))}
    </div>
  );
}
