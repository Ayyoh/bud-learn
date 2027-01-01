import type { DirectMessage, ReactionFace } from "@budlearn/contracts";
import { Pin } from "lucide-react";
import type { ReactNode } from "react";
import { Markdown } from "@/components/markdown/markdown";
import { Button } from "@/components/ui/button";
import { Avatar, BudFace, faces } from "@/features/look";
import { formatDate, formatTime } from "@/lib/days";
import { cn } from "@/lib/utils";
import { cardFrom } from "./card-from";
import type { Outgoing } from "./chat";
import { ExtraCard } from "./extra-card";
import { GroupQuizCard } from "./group-quiz-card";
import { MessageMenu } from "./message-menu";
import { LocalPicture, SentPicture } from "./picture";
import { Quote } from "./quote";
import { SessionCard } from "./session-card";
import { SetCard } from "./set-card";

/** Messages closer together than this share one time. */
const TOGETHER_MS = 5 * 60_000;
const CARD = "w-72 max-w-full";

interface MessageListProps {
  messages: DirectMessage[];
  /** The friend's name. Null in a group, where each message says who sent it. */
  friend: string | null;
  outgoing: Outgoing[];
  /** Not there when the student can't write here. */
  onReact?: ((message: DirectMessage, face: ReactionFace | null) => void) | undefined;
  /** Not there when the student can't write here. */
  onReply?: ((message: DirectMessage) => void) | undefined;
  /** Not there when the student can't write here. */
  onEdit?: ((message: DirectMessage) => void) | undefined;
  /** Pins a message, or stops that. Not there when the student can't write here. */
  onPin?: ((message: DirectMessage) => void) | undefined;
  onSaveCard: (card: { front: string; back: string }) => void;
  onDelete: (message: DirectMessage) => void;
  onReport: (message: DirectMessage) => void;
  onSendAgain: (message: Outgoing) => void;
  onDiscard: (id: string) => void;
}

export function MessageList({ messages, friend, outgoing, onReact, onReply, onEdit, onPin, onSaveCard, onDelete, onReport, onSendAgain, onDiscard }: MessageListProps) {
  // Everything before the last one that was seen was seen too.
  const lastSeen = messages.findLast(({ seenBy }) => seenBy > 0)?.id;
  const known = new Set(messages.map(({ id }) => id));
  return (
    <ol role="log" aria-label="Messages" className="flex flex-col gap-1">
      {messages.map((message, index) => {
        const { id, mine, from, bud, replyTo, seenBy, sentAt, edited, pinned } = message;
        const card = cardFrom(message);
        const name = bud ? "Bud" : from.name;
        const day = formatDate(sentAt);
        /** Whether the two show as one, sent in one go. */
        const isTogether = (one: DirectMessage | undefined, other: DirectMessage | undefined) =>
          one !== undefined &&
          other !== undefined &&
          one.from.username === other.from.username &&
          (one.bud === null) === (other.bud === null) &&
          Date.parse(other.sentAt) - Date.parse(one.sentAt) <= TOGETHER_MS &&
          formatDate(one.sentAt) === formatDate(other.sentAt);
        const before = messages[index - 1];
        const isFirst = !isTogether(before, message);
        const isLast = !isTogether(message, messages[index + 1]);
        const showsSender = friend === null && !mine;
        const seen = id === lastSeen && (friend === null ? `Seen by ${seenBy}` : "Seen");
        return (
          <li key={id} data-message={id} tabIndex={-1} className={cn("flex flex-col rounded-lg outline-none focus:bg-accent/60 motion-safe:transition-colors", mine ? "items-end" : "items-start", isLast && "mb-2", showsSender && "pl-9")}>
            {(!before || formatDate(before.sentAt) !== day) && (
              <p className={cn("my-3 self-center text-xs text-muted-foreground", showsSender && "-ml-9")}>{day}</p>
            )}
            {showsSender && isFirst ? (
              <p className="relative mb-1 px-1 text-xs text-muted-foreground">
                {bud ? (
                  <BudFace face="happy" className="absolute top-0 -left-9 size-7" />
                ) : (
                  <Avatar name={from.name} border={from.border} picture={from.avatar} className="absolute top-0 -left-9 size-7 text-xs" />
                )}
                {name}
                <span className="sr-only">: </span>
              </p>
            ) : (
              <span className="sr-only">{mine ? "You" : name}: </span>
            )}
            <div className={cn("group/message flex max-w-[88%] items-center gap-1", mine && "flex-row-reverse")}>
              <div className={cn("flex min-w-0 flex-col", mine ? "items-end" : "items-start")}>
                {replyTo && !message.deleted && (
                  <Quote message={replyTo} className="mt-1 mb-1.5" onOpen={known.has(replyTo.id) ? () => goTo(replyTo.id) : undefined} />
                )}
                <Content message={message} friend={friend} />
                <Reactions message={message} onReact={onReact && ((face) => onReact(message, face))} />
              </div>
              {!message.deleted && (
                <MessageMenu
                  message={message}
                  onReact={onReact && ((face) => onReact(message, face))}
                  onReply={onReply && message.bud !== "thinking" ? () => onReply(message) : undefined}
                  onEdit={onEdit && (() => onEdit(message))}
                  onPin={onPin && message.bud !== "thinking" ? () => onPin(message) : undefined}
                  onSaveCard={card ? () => onSaveCard(card) : undefined}
                  onDelete={() => onDelete(message)}
                  onReport={() => onReport(message)}
                />
              )}
            </div>
            {(isLast || seen || edited || pinned) && (
              <p className="mt-1 flex items-center gap-1 px-1 text-xs text-muted-foreground tabular-nums">
                {pinned && (
                  <>
                    <Pin aria-hidden className="size-3" />
                    <span className="sr-only">Pinned</span>
                  </>
                )}
                {isLast && <time dateTime={sentAt}>{formatTime(sentAt)}</time>}
                {[edited && "Edited", seen].filter(Boolean).map((note, noteIndex) => (
                  <span key={String(note)}>
                    {(isLast || noteIndex > 0) && "· "}
                    {note}
                  </span>
                ))}
              </p>
            )}
          </li>
        );
      })}
      {outgoing.map((message) => (
        <li key={message.id} className="flex flex-col items-end">
          <span className="sr-only">You: </span>
          <div className="flex max-w-[80%] flex-col items-end gap-1 opacity-60">
            {message.replyTo && <Quote message={message.replyTo} className="mt-1" />}
            {message.picture && <LocalPicture file={message.picture} />}
            {message.text && <Bubble mine>{message.text}</Bubble>}
          </div>
          {message.error ? (
            <div role="alert" className="mt-1 flex flex-wrap items-center justify-end gap-1 text-xs text-destructive">
              {message.error}
              <Button variant="ghost" size="xs" onClick={() => onSendAgain(message)}>
                Try again
              </Button>
              <Button variant="ghost" size="xs" onClick={() => onDiscard(message.id)}>
                Discard
              </Button>
            </div>
          ) : (
            <p className="mt-1 px-1 text-xs text-muted-foreground">Sending…</p>
          )}
        </li>
      ))}
    </ol>
  );
}

/** Brings a message into view, and marks it by moving the focus there. */
export function goTo(id: string) {
  const message = document.querySelector<HTMLElement>(`[data-message="${id}"]`);
  message?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  message?.focus({ preventScroll: true });
}

function Content({ message: { id, mine, from, bud, text, set, extra, groupQuiz, session, picture, deleted }, friend }: { message: DirectMessage; friend: string | null }) {
  if (deleted) return <p className="rounded-2xl border border-dashed px-3.5 py-2 text-sm text-muted-foreground italic">Message deleted</p>;
  if (session) return <SessionCard messageId={id} session={session} className={CARD} />;
  if (set && groupQuiz) return <GroupQuizCard messageId={id} title={set.title} quiz={groupQuiz} className={CARD} />;
  if (set) return <SetCard messageId={id} set={set} mine={mine} sender={from.name} receiver={friend} className={CARD} />;
  if (extra) return <ExtraCard extra={extra} className={extra.type === "answer" ? "w-96 max-w-full" : CARD} />;
  if (picture) {
    return (
      <div className={cn("flex max-w-full flex-col gap-1", mine ? "items-end" : "items-start")}>
        <SentPicture id={id} picture={picture} sender={mine ? "you" : from.name} />
        {text && <Bubble mine={mine}>{text}</Bubble>}
      </div>
    );
  }
  if (bud === "thinking") return <p className="rounded-2xl rounded-bl-md bg-muted px-3.5 py-2 text-sm text-muted-foreground motion-safe:animate-pulse">Bud is thinking…</p>;
  if (bud === "failed") return <p className="rounded-2xl border border-dashed px-3.5 py-2 text-sm text-muted-foreground">{text}</p>;
  if (bud) {
    return (
      <div className="max-w-full rounded-2xl rounded-bl-md bg-muted px-3.5 py-2 text-sm">
        <Markdown text={text} />
      </div>
    );
  }
  return <Bubble mine={mine}>{text}</Bubble>;
}

const Bubble = ({ mine, className, children }: { mine: boolean; className?: string; children: ReactNode }) => (
  <p
    className={cn(
      "max-w-full rounded-2xl px-3.5 py-2 text-sm whitespace-pre-wrap wrap-anywhere",
      mine ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md bg-muted",
      className,
    )}
  >
    {children}
  </p>
);

/** The faces on a message. Pressing one puts it there too, or takes it back. */
function Reactions({ message: { reactions }, onReact }: { message: DirectMessage; onReact: ((face: ReactionFace | null) => void) | undefined }) {
  if (reactions.length === 0) return null;
  return (
    <div role="group" aria-label="Reactions" className="relative -mt-1.5 flex flex-wrap gap-1 px-1.5">
      {reactions.map(({ face, count, mine }) => (
        <button
          key={face}
          type="button"
          aria-pressed={mine}
          aria-label={`${faces[face].label}, ${count}`}
          title={faces[face].label}
          disabled={!onReact}
          onClick={() => onReact?.(mine ? null : face)}
          className={cn(
            "flex h-6.5 items-center gap-1 rounded-full border bg-card px-1.5 text-xs tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-ring/50 motion-safe:animate-in motion-safe:zoom-in-50 enabled:hover:bg-accent",
            mine && "border-foreground/40 bg-accent",
          )}
        >
          <BudFace face={face} className="size-4.5" />
          {count > 1 && count}
        </button>
      ))}
    </div>
  );
}
