import { asksBud, type ChatTarget, DIRECT_MESSAGE_MAX, type DirectMessage, type MessagePreview, PICTURE_TYPES, type ReactionFace } from "@budlearn/contracts";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowDown, ArrowLeft, Bell, BellOff, Search as SearchIcon, Swords, Users, X } from "lucide-react";
import { type ReactNode, use, useEffect, useEffectEvent, useRef, useState } from "react";
import { MessageBox } from "@/components/message-box";
import { Modal } from "@/components/modal";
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
import { SaveCard } from "@/features/flashcards";
import { ChallengeContext, liveFriendsQuery, ReportContext, SendSetContext } from "@/features/friends";
import { GroupGoalBar } from "@/features/groups";
import { Avatar } from "@/features/look";
import { api } from "@/lib/api";
import { errorMessage, isNotFound } from "@/lib/errors";
import { isLargerThan, pictureMaxMb } from "@/lib/uploads";
import { cn } from "@/lib/utils";
import { AddMenu } from "./add-menu";
import { goTo, MessageList } from "./message-list";
import { LocalPicture } from "./picture";
import { PinnedBar } from "./pinned-bar";
import { PlanSession } from "./plan-session";
import { directChatQuery, directChatsQuery, isChat, keyOf } from "./queries";
import { Quote } from "./quote";
import { Search } from "./search";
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
  /** The message the chat is opened at, instead of at the latest. */
  const [target, setTarget] = useState<{ id: string; position: number } | null>(null);
  const { data, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage, hasPreviousPage, fetchPreviousPage, isFetchingPreviousPage } = useInfiniteQuery({
    ...directChatQuery(to, target?.position),
    refetchOnMount: "always",
    placeholderData: (before) => before,
  });
  const { data: friends } = useQuery(liveFriendsQuery);
  const chat = data?.pages[0];
  const messages = data?.pages.toReversed().flatMap((page) => page.messages) ?? [];
  const { outgoing, send, sendAgain, discard } = useSending(to);
  const { react, remove, edit, pin } = useMessageChanges();
  const mute = useMute(to);
  const [replying, setReplying] = useState<DirectMessage | null>(null);
  const [picture, setPicture] = useState<File | null>(null);
  const [pictureProblem, setPictureProblem] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  /** Goes up when the text is changed from outside, which starts the box anew. */
  const [asked, setAsked] = useState(0);
  const [deleting, setDeleting] = useState<DirectMessage | null>(null);
  /** The message that is being changed, with what it should say. */
  const [editing, setEditing] = useState<{ message: DirectMessage; text: string } | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [isPlanning, setIsPlanning] = useState(false);
  const [card, setCard] = useState<{ front: string; back: string } | null>(null);
  // Still shown while the window fades out.
  const [shownCard, setShownCard] = useState(card);
  if (card && card !== shownCard) setShownCard(card);
  const typing = useTyping(to);
  const sayTyping = useSayTyping(to);
  const latest = messages.at(-1);
  // Nobody has read the latest ones while they look at earlier ones.
  useReading(to, target ? undefined : latest?.id);
  const [latestId, latestFrom] = [latest?.id, latest?.from.username];
  useEffect(() => {
    if (latestId && latestFrom) stopTyping(to, latestFrom);
  }, [to, latestId, latestFrom]);
  const isTargetHere = target !== null && messages.some(({ id }) => id === target.id);
  useEffect(() => {
    if (target && isTargetHere) goTo(target.id);
  }, [target, isTargetHere]);
  // On to what was put there, with room to go on at its end.
  useEffect(() => {
    if (asked === 0) return;
    box.current?.focus();
    box.current?.setSelectionRange(box.current.value.length, box.current.value.length);
  }, [asked]);
  /** The last message before later ones were asked for, which stays in view when they come. */
  const readUpTo = useRef<string | null>(null);
  useEffect(() => {
    if (readUpTo.current && readUpTo.current !== latestId) {
      goTo(readUpTo.current);
      readUpTo.current = null;
    }
  }, [latestId]);

  if (!chat) {
    if (isNotFound(error)) return <Note>{errorMessage(error, "")}</Note>;
    if (error) return <Note><LoadError message="Couldn't load your messages." onRetry={() => void refetch()} /></Note>;
    return <Note><Loading label="Loading messages…" /></Note>;
  }
  const { person, group, canWrite, muted, pinned } = chat;
  const name = person?.name ?? group?.name ?? "";
  const online = friends?.friends.some((friend) => friend.username === person?.username && friend.online) ?? false;
  const known = new Set(messages.map(({ id }) => id));
  const failed = [react, remove, edit, pin, mute].find(({ isError }) => isError);
  const draftKey = keyOf(to);
  // As it is now: it can be taken back while an answer is being written.
  const answered = replying && messages.find(({ id, deleted }) => id === replying.id && !deleted);

  /** Brings a message into view, wherever in the chat it is. */
  function jumpTo(message: { id: string; position: number }) {
    setIsSearching(false);
    if (known.has(message.id) && !isSearching) goTo(message.id);
    else setTarget({ id: message.id, position: message.position });
  }
  /** What is changed takes the place of what was being written, which comes back afterwards. */
  function startEditing(message: DirectMessage, text = message.text) {
    setEditing({ message, text });
    setReplying(null);
    setPicture(null);
    setAsked((times) => times + 1);
  }
  function stopEditing() {
    setEditing(null);
    setAsked((times) => times + 1);
  }
  function attach(file: File) {
    const problem = !PICTURE_TYPES.some((type) => type === file.type)
      ? "Choose a picture: PNG, JPG, WebP, GIF or AVIF."
      : isLargerThan(file, pictureMaxMb)
        ? `Pictures can be up to ${pictureMaxMb} MB.`
        : null;
    setPictureProblem(problem);
    if (!problem) setPicture(file);
    box.current?.focus();
  }
  function askBud() {
    const typed = drafts.get(draftKey) ?? "";
    if (!asksBud(typed)) drafts.set(draftKey, `@Bud ${typed}`.slice(0, DIRECT_MESSAGE_MAX));
    setAsked((times) => times + 1);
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
        <Button
          size="icon-sm"
          variant="ghost"
          className="ml-auto shrink-0"
          aria-pressed={isSearching}
          aria-label="Search this chat"
          title="Search"
          onClick={() => setIsSearching(!isSearching)}
        >
          <SearchIcon aria-hidden />
        </Button>
        {canWrite && (
          <Button
            size="icon-sm"
            variant="ghost"
            className="shrink-0"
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
            <span className="max-lg:hidden">Battle</span>
          </Button>
        )}
      </header>
      {group && <GroupGoalBar id={group.id} onOpen={onOpenDetails} />}
      <PinnedBar pinned={pinned} onOpen={jumpTo} />
      {isSearching && <Search to={to} onOpen={jumpTo} onClose={() => setIsSearching(false)} />}
      {/* Turned around, so it starts at the latest message and stays there when new ones come in. */}
      <div className={cn("flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain px-4 py-4", isSearching && "hidden")}>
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
            outgoing={target ? [] : outgoing.filter(({ id }) => !known.has(id))}
            onReact={canWrite ? ({ id }, face) => react.mutate({ id, face }) : undefined}
            onReply={
              canWrite
                ? (message) => {
                    setReplying(message);
                    setAsked((times) => times + 1);
                  }
                : undefined
            }
            onEdit={canWrite ? (message) => startEditing(message) : undefined}
            onPin={canWrite ? ({ id, pinned: isPinned }) => pin.mutate({ id, pinned: !isPinned }) : undefined}
            onSaveCard={setCard}
            onDelete={setDeleting}
            onReport={({ id, from }) => report({ username: from.username, name: from.name, messageId: id })}
            onSendAgain={sendAgain}
            onDiscard={discard}
          />
          {hasPreviousPage && (
            <div className="mt-2 text-center">
              <Button
                variant="ghost"
                size="sm"
                disabled={isFetchingPreviousPage}
                onClick={() => {
                  readUpTo.current = latestId ?? null;
                  void fetchPreviousPage();
                }}
              >
                {isFetchingPreviousPage ? "Loading…" : "Show later messages"}
              </Button>
            </div>
          )}
          {messages.length === 0 && outgoing.length === 0 && (
            <p className="py-16 text-center text-sm text-muted-foreground">
              {!canWrite ? "You have no messages with them." : person ? `Say hi to ${name}, or send them a quiz.` : "Nobody wrote anything since you joined. Say hi, or share a quiz."}
            </p>
          )}
        </div>
      </div>
      <footer className="relative shrink-0 border-t p-3">
        {target && !isSearching && (
          <Button size="sm" variant="outline" className="absolute -top-11 left-1/2 -translate-x-1/2 rounded-full bg-card shadow-md dark:bg-card" onClick={() => setTarget(null)}>
            <ArrowDown aria-hidden />
            Latest messages
          </Button>
        )}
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
            draft={editing ? editing.text : (drafts.get(draftKey) ?? "")}
            onDraft={(text) => {
              if (editing) return;
              if (text) drafts.set(draftKey, text);
              else drafts.delete(draftKey);
              sayTyping(text);
            }}
            // Not on phones, where it would bring up the keyboard over the messages.
            autoFocus={asked > 0 || window.matchMedia("(hover: hover)").matches}
            hasMore={editing ? editing.message.picture !== null : picture !== null}
            onFiles={([file]) => file && !editing && attach(file)}
            onSend={(text) => {
              if (editing) {
                const { message } = editing;
                stopEditing();
                // What they typed isn't lost when it fails.
                if (text !== message.text) edit.mutate({ id: message.id, text }, { onError: () => startEditing(message, text) });
                return;
              }
              setTarget(null);
              send({ text, picture: picture ?? undefined, replyTo: answered ? quoted(answered) : undefined });
              setReplying(null);
              setPicture(null);
              setPictureProblem(null);
            }}
            above={
              editing ? (
                <div className="mb-2 flex items-start gap-2 border-b px-1 pb-2">
                  <Quote message={quoted(editing.message)} label="Editing your message" className="flex-1" />
                  <Button type="button" variant="ghost" size="icon-sm" aria-label="Don't change it" onClick={stopEditing}>
                    <X aria-hidden />
                  </Button>
                </div>
              ) : (answered || picture) && (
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
            {!editing && (
              <AddMenu
                onPicture={attach}
                onSet={() => sendSet({ to, name })}
                group={
                  group
                    ? { onQuiz: () => sendSet({ to, name, isGroupQuiz: true }), onSession: () => setIsPlanning(true), onAskBud: askBud }
                    : undefined
                }
              />
            )}
          </MessageBox>
        ) : (
          <p className="py-2 text-center text-sm text-muted-foreground">You can only message friends.</p>
        )}
      </footer>
      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{deleting?.session ? "Call off this study session?" : "Delete this message?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting?.session
                ? "It disappears for everyone, with the reminders in their planners."
                : "It disappears for everyone in this chat. They still see that something was deleted."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleting && remove.mutate(deleting.id)}>{deleting?.session ? "Call it off" : "Delete"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {group && (
        <Modal title="Plan a study session" open={isPlanning} onClose={() => setIsPlanning(false)}>
          <PlanSession
            groupId={group.id}
            onPlanned={() => {
              setIsPlanning(false);
              setTarget(null);
            }}
          />
        </Modal>
      )}
      <Modal title="Save as a flashcard" open={card !== null} onClose={() => setCard(null)}>
        {shownCard && <SaveCard {...shownCard} onDone={() => setCard(null)} />}
      </Modal>
    </section>
  );
}

const Note = ({ children }: { children: ReactNode }) => (
  <div className="flex h-full items-center justify-center bg-card p-6 text-center text-sm text-muted-foreground">{children}</div>
);

/** A message in short, as it shows above an answer to it. */
const quoted = ({ id, mine, from, bud, text, set, extra, session, picture, deleted }: DirectMessage) => ({
  id,
  mine,
  from: bud ? "Bud" : from.name,
  text: session?.title ?? text,
  set,
  extra: session ? ("session" as const) : (extra?.type ?? null),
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

/** Faces on messages, pinning them, and changing or taking back the student's own. */
function useMessageChanges() {
  const queryClient = useQueryClient();
  const onSettled = () => queryClient.invalidateQueries({ queryKey: directChatsQuery.queryKey });
  return {
    react: useMutation({ mutationFn: ({ id, face }: { id: string; face: ReactionFace | null }) => api.reactTo(id, face), onSettled }),
    edit: useMutation({ mutationFn: ({ id, text }: { id: string; text: string }) => api.editDirectMessage(id, text), onSettled }),
    pin: useMutation({ mutationFn: ({ id, pinned }: { id: string; pinned: boolean }) => api.pinMessage(id, pinned), onSettled }),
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
