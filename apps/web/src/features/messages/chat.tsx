import { type ChatTarget, DIRECT_MESSAGE_MAX, type DirectMessage, type ReactionFace } from "@budlearn/contracts";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Plus, Swords, Users } from "lucide-react";
import { type ReactNode, use, useEffect, useEffectEvent, useState } from "react";
import { MessageBox } from "@/components/message-box";
import { LoadError, Loading } from "@/components/query-state";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { ChallengeContext, liveFriendsQuery, ReportContext, SendSetContext } from "@/features/friends";
import { Avatar } from "@/features/look";
import { api } from "@/lib/api";
import { errorMessage, isNotFound } from "@/lib/errors";
import { MessageList } from "./message-list";
import { directChatQuery, directChatsQuery, isChat, keyOf } from "./queries";
import { stopTyping, useSayTyping, useTyping } from "./typing";

/** What was typed and not sent, by chat. Kept until the page is loaded again. */
const drafts = new Map<string, string>();

/** A message on its way. */
export interface Outgoing {
  id: string;
  text: string;
  error?: string;
}

interface ChatProps {
  /** Has to stay the same object while the chat is open. */
  to: ChatTarget;
  /** Shows a way back to the list, where only one of them fits. */
  hasBack?: boolean;
  /** Opens the friend's profile, or what else there is to a group. */
  onOpenDetails?: (() => void) | undefined;
}

/** The messages with one friend or of one group. Fills the height it is given. */
export function Chat({ to, hasBack = false, onOpenDetails }: ChatProps) {
  const challenge = use(ChallengeContext);
  const sendSet = use(SendSetContext);
  const report = use(ReportContext);
  const { data, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery({
    ...directChatQuery(to),
    refetchOnMount: "always",
  });
  const { data: friends } = useQuery(liveFriendsQuery);
  const chat = data?.pages[0];
  const messages = data?.pages.toReversed().flatMap((page) => page.messages) ?? [];
  const { outgoing, send, sendAgain, discard } = useSending(to);
  const { react, remove } = useMessageChanges();
  const [deleting, setDeleting] = useState<DirectMessage | null>(null);
  const typing = useTyping(to);
  const sayTyping = useSayTyping(to);
  const latest = messages.at(-1);
  useReading(to, latest?.id);
  const [latestId, latestFrom] = [latest?.id, latest?.from.username];
  useEffect(() => {
    if (latestId && latestFrom) stopTyping(to, latestFrom);
  }, [to, latestId, latestFrom]);

  if (!chat) {
    if (isNotFound(error)) return <Note>{errorMessage(error, "")}</Note>;
    if (error) return <Note><LoadError message="Couldn't load your messages." onRetry={() => void refetch()} /></Note>;
    return <Note><Loading label="Loading messages…" /></Note>;
  }
  const { person, group, canWrite } = chat;
  const name = person?.name ?? group?.name ?? "";
  const online = friends?.friends.some((friend) => friend.username === person?.username && friend.online) ?? false;
  const known = new Set(messages.map(({ id }) => id));
  const failed = [react, remove].find(({ isError }) => isError);
  const draftKey = keyOf(to);
  const who = (
    <>
      {person ? (
        <span className="relative shrink-0">
          <Avatar name={person.name} border={person.border} picture={person.avatar} className="size-9 text-sm" />
          {online && <span aria-hidden className="absolute right-0 bottom-0 size-2.5 rounded-full bg-online ring-2 ring-card" />}
        </span>
      ) : (
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted">
          <Users aria-hidden className="size-4" />
        </span>
      )}
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">{name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {typing ?? (person ? (online ? "Online" : `@${person.username}`) : "Members, decks and ranking")}
        </span>
      </span>
    </>
  );
  return (
    <section aria-label={person ? `Messages with ${name}` : `Messages in ${name}`} className="flex h-full min-w-0 flex-col bg-card">
      <header className="flex shrink-0 items-center gap-2 border-b px-4 py-2.5">
        {hasBack && (
          <Button asChild variant="ghost" size="icon-sm" className="-ml-2 md:hidden">
            <Link to="/messages" aria-label="All messages">
              <ArrowLeft aria-hidden />
            </Link>
          </Button>
        )}
        {onOpenDetails ? (
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={person ? `Open ${name}'s profile` : `Open details of ${name}`}
            className="flex min-w-0 items-center gap-3 rounded-md text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            onClick={onOpenDetails}
          >
            {who}
          </button>
        ) : (
          <div className="flex min-w-0 items-center gap-3">{who}</div>
        )}
        {canWrite && person && (
          <Button size="sm" variant="outline" className="ml-auto" aria-haspopup="dialog" aria-label={`Battle ${name}`} onClick={() => challenge(person.username)}>
            <Swords aria-hidden />
            Battle
          </Button>
        )}
      </header>
      {/* Turned around, so it starts at the latest message and stays there when new ones come in. */}
      <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain px-4 py-4">
        <div>
          {hasNextPage && (
            <div className="mb-4 text-center">
              <Button variant="ghost" size="sm" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>
                {isFetchingNextPage ? "Loading…" : "Show earlier messages"}
              </Button>
            </div>
          )}
          <MessageList
            friend={person && name}
            messages={messages}
            outgoing={outgoing.filter(({ id }) => !known.has(id))}
            onReact={canWrite ? ({ id }, face) => react.mutate({ id, face }) : undefined}
            onDelete={setDeleting}
            onReport={({ id, from }) => report({ username: from.username, name: from.name, messageId: id })}
            onSendAgain={sendAgain}
            onDiscard={discard}
          />
          {messages.length === 0 && outgoing.length === 0 && (
            <p className="py-16 text-center text-sm text-muted-foreground">
              {!canWrite ? "You have no messages with them." : person ? `Say hi to ${name}, or send them a quiz.` : "Nobody wrote anything since you joined. Say hi, or share a quiz."}
            </p>
          )}
        </div>
      </div>
      <footer className="shrink-0 border-t p-3">
        {failed && (
          <p role="alert" className="mb-2 px-1 text-xs text-destructive">
            {errorMessage(failed.error, "That didn't work. Try again.")}
          </p>
        )}
        {canWrite ? (
          <MessageBox
            label={`Message ${name}`}
            placeholder={`Message ${name}`}
            maxLength={DIRECT_MESSAGE_MAX}
            draft={drafts.get(draftKey) ?? ""}
            onDraft={(text) => {
              if (text) drafts.set(draftKey, text);
              else drafts.delete(draftKey);
              sayTyping(text);
            }}
            // Not on phones, where it would bring up the keyboard over the messages.
            autoFocus={window.matchMedia("(hover: hover)").matches}
            onSend={send}
          >
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-haspopup="dialog"
              aria-label="Share a quiz or deck"
              title="Share a quiz or deck"
              onClick={() => sendSet({ to, name })}
            >
              <Plus aria-hidden />
            </Button>
          </MessageBox>
        ) : (
          <p className="py-2 text-center text-sm text-muted-foreground">You can only message friends.</p>
        )}
      </footer>
      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this message?</AlertDialogTitle>
            <AlertDialogDescription>It disappears for everyone in this chat. They still see that something was deleted.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleting && remove.mutate(deleting.id)}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

const Note = ({ children }: { children: ReactNode }) => (
  <div className="flex h-full items-center justify-center bg-card p-6 text-center text-sm text-muted-foreground">{children}</div>
);

/** Faces on messages, and taking the student's own back. */
function useMessageChanges() {
  const queryClient = useQueryClient();
  const onSettled = () => queryClient.invalidateQueries({ queryKey: directChatsQuery.queryKey });
  return {
    react: useMutation({ mutationFn: ({ id, face }: { id: string; face: ReactionFace | null }) => api.reactTo(id, face), onSettled }),
    remove: useMutation({ mutationFn: api.deleteDirectMessage, onSettled }),
  };
}

/** Shows messages at once and sends them one after another. Those that fail stay, to be sent again. */
function useSending(to: ChatTarget) {
  const queryClient = useQueryClient();
  const [outgoing, setOutgoing] = useState<Outgoing[]>([]);
  const discard = (id: string) => setOutgoing((all) => all.filter((message) => message.id !== id));
  const { mutate } = useMutation({
    scope: { id: `messages ${keyOf(to)}` },
    mutationFn: ({ id, text }: Outgoing) => api.sendDirectMessage(to, { id, text }),
    onSuccess: async (_result, { id }) => {
      await queryClient.invalidateQueries({ queryKey: directChatsQuery.queryKey });
      discard(id);
    },
    onError: (error, { id }) =>
      setOutgoing((all) => all.map((message) => (message.id === id ? { ...message, error: errorMessage(error, "Couldn't send this.") } : message))),
  });
  return {
    outgoing,
    discard,
    send(text: string) {
      const message = { id: crypto.randomUUID(), text };
      setOutgoing((all) => [...all, message]);
      mutate(message);
    },
    sendAgain({ id, text }: Outgoing) {
      const message = { id, text };
      setOutgoing((all) => all.map((other) => (other.id === id ? message : other)));
      mutate(message);
    },
  };
}

/** Marks messages as read while the student has them in front of them. */
function useReading(to: ChatTarget, latestId: string | undefined) {
  const queryClient = useQueryClient();
  const { queryKey } = directChatsQuery;
  const { data: unread = 0 } = useQuery({
    ...directChatsQuery,
    select: (chats) => chats.find((chat) => isChat(chat, to))?.unread ?? 0,
  });
  const read = useMutation({
    mutationFn: () => api.readDirectChat(to),
    onSuccess: () =>
      queryClient.setQueryData(queryKey, (chats) => chats?.map((chat) => (isChat(chat, to) ? { ...chat, unread: 0 } : chat))),
  });
  const markRead = useEffectEvent(() => read.mutate());
  useEffect(() => {
    if (unread > 0 && latestId) markRead();
  }, [unread, latestId]);
}
