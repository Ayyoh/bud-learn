import { asksBud, type ChatTarget, DIRECT_MESSAGE_MAX, type DirectMessage, type MessagePreview, PICTURE_MAX_BYTES, PICTURE_TYPES, type ReactionFace } from "@budlearn/contracts";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Bell, BellOff, Swords, Users, X } from "lucide-react";
import { type ReactNode, use, useEffect, useEffectEvent, useRef, useState } from "react";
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
import { GroupGoalBar } from "@/features/groups";
import { Avatar } from "@/features/look";
import { api } from "@/lib/api";
import { errorMessage, isNotFound } from "@/lib/errors";
import { AddMenu } from "./add-menu";
import { MessageList } from "./message-list";
import { LocalPicture } from "./picture";
import { directChatQuery, directChatsQuery, isChat, keyOf } from "./queries";
import { Quote } from "./quote";
import { stopTyping, useSayTyping, useTyping } from "./typing";

/** What was typed and not sent, by chat. Kept until the page is loaded again. */
const drafts = new Map<string, string>();

/** A message on its way. */
export interface Outgoing {
  id: string;
  text: string;
  picture?: File | undefined;
  /** The message it answers. */
  replyTo?: (MessagePreview & { id: string }) | undefined;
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
  const mute = useMute(to);
  const [replying, setReplying] = useState<DirectMessage | null>(null);
  const [picture, setPicture] = useState<File | null>(null);
  const [pictureProblem, setPictureProblem] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  /** Goes up when the text is changed from outside, which starts the box anew. */
  const [asked, setAsked] = useState(0);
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
  const { person, group, canWrite, muted } = chat;
  const name = person?.name ?? group?.name ?? "";
  const online = friends?.friends.some((friend) => friend.username === person?.username && friend.online) ?? false;
  const known = new Set(messages.map(({ id }) => id));
  const failed = [react, remove, mute].find(({ isError }) => isError);
  const draftKey = keyOf(to);
  // As it is now: it can be taken back while an answer is being written.
  const answered = replying && messages.find(({ id, deleted }) => id === replying.id && !deleted);

  function attach(file: File) {
    const problem = !PICTURE_TYPES.some((type) => type === file.type)
      ? "Choose a picture: PNG, JPG, WebP, GIF or AVIF."
      : file.size > PICTURE_MAX_BYTES
        ? `Pictures can be up to ${PICTURE_MAX_BYTES / 1024 / 1024} MB.`
        : null;
    setPictureProblem(problem);
    if (!problem) setPicture(file);
    box.current?.focus();
  }
  function askBud() {
    const typed = drafts.get(draftKey) ?? "";
    if (!asksBud(typed)) drafts.set(draftKey, `@Bud ${typed}`.slice(0, DIRECT_MESSAGE_MAX));
    setAsked(asked + 1);
  }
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
        {canWrite && (
          <Button
            size="icon-sm"
            variant="ghost"
            className="ml-auto shrink-0"
            aria-pressed={muted}
            aria-label={`Mute ${name}`}
            title={muted ? "Muted: new messages don't count in the sidebar" : "Mute"}
            disabled={mute.isPending}
            onClick={() => mute.mutate(!muted)}
          >
            {muted ? <BellOff aria-hidden /> : <Bell aria-hidden />}
          </Button>
        )}
        {canWrite && person && (
          <Button size="sm" variant="outline" aria-haspopup="dialog" aria-label={`Battle ${name}`} onClick={() => challenge(person.username)}>
            <Swords aria-hidden />
            Battle
          </Button>
        )}
      </header>
      {group && <GroupGoalBar id={group.id} onOpen={onOpenDetails} />}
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
            onReply={
              canWrite
                ? (message) => {
                    setReplying(message);
                    box.current?.focus();
                  }
                : undefined
            }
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
        {pictureProblem && (
          <p role="alert" className="mb-2 px-1 text-xs text-destructive">
            {pictureProblem}
          </p>
        )}
        {canWrite ? (
          <MessageBox
            key={asked}
            boxRef={box}
            label={`Message ${name}`}
            placeholder={group ? "Message or ask @Bud" : `Message ${name}`}
            maxLength={DIRECT_MESSAGE_MAX}
            draft={drafts.get(draftKey) ?? ""}
            onDraft={(text) => {
              if (text) drafts.set(draftKey, text);
              else drafts.delete(draftKey);
              sayTyping(text);
            }}
            // Not on phones, where it would bring up the keyboard over the messages.
            autoFocus={asked > 0 || window.matchMedia("(hover: hover)").matches}
            hasMore={picture !== null}
            onFiles={([file]) => file && attach(file)}
            onSend={(text) => {
              send({ text, picture: picture ?? undefined, replyTo: answered ? quoted(answered) : undefined });
              setReplying(null);
              setPicture(null);
              setPictureProblem(null);
            }}
            above={
              (answered || picture) && (
                <div className="mb-2 space-y-2 border-b px-1 pb-2">
                  {answered && (
                    <div className="flex items-start gap-2">
                      <Quote message={quoted(answered)} className="flex-1" />
                      <Button type="button" variant="ghost" size="icon-sm" aria-label="Don't reply to this" onClick={() => setReplying(null)}>
                        <X aria-hidden />
                      </Button>
                    </div>
                  )}
                  {picture && (
                    <div className="flex items-start justify-between gap-2">
                      <LocalPicture file={picture} className="max-h-24 max-w-40 rounded-lg" />
                      <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove the picture" onClick={() => setPicture(null)}>
                        <X aria-hidden />
                      </Button>
                    </div>
                  )}
                </div>
              )
            }
          >
            <AddMenu onPicture={attach} onSet={() => sendSet({ to, name })} onAskBud={group ? askBud : undefined} />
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

/** A message in short, as it shows above an answer to it. */
const quoted = ({ id, mine, from, bud, text, set, extra, picture, deleted }: DirectMessage) => ({
  id,
  mine,
  from: bud ? "Bud" : from.name,
  text,
  set,
  extra: extra?.type ?? null,
  picture: picture !== null,
  deleted,
});

/** Keeps new messages of a chat out of the number in the sidebar, or lets them count again. */
function useMute(to: ChatTarget) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (muted: boolean) => api.muteChat(to, muted),
    onSettled: () => queryClient.invalidateQueries({ queryKey: directChatsQuery.queryKey }),
  });
}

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
    mutationFn: ({ id, text, picture, replyTo }: Outgoing) => {
      const message = { id, text, replyTo: replyTo?.id ?? null };
      return picture ? api.sendPicture(to, picture, message) : api.sendDirectMessage(to, message);
    },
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
    send(content: Omit<Outgoing, "id" | "error">) {
      const message = { id: crypto.randomUUID(), ...content };
      setOutgoing((all) => [...all, message]);
      mutate(message);
    },
    sendAgain(failed: Outgoing) {
      const message = { ...failed };
      delete message.error;
      setOutgoing((all) => all.map((other) => (other.id === message.id ? message : other)));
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
