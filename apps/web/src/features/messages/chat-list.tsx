import type { DirectChatSummary, Friends, GroupRef, Person } from "@budlearn/contracts";
import type { UseQueryResult } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { BellOff, Users } from "lucide-react";
import { type ReactNode, useState } from "react";
import { LoadError, Loading } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar } from "@/features/look";
import { formatDate, formatTime } from "@/lib/days";
import { cn } from "@/lib/utils";
import { describe } from "./describe";
import { Count } from "./unread";

/** A search only helps from about this many. */
const LONG = 8;

/** Chats with the latest first, and below them the friends without one yet. */
export function ChatList({ chats, friends }: { chats: UseQueryResult<DirectChatSummary[]>; friends: UseQueryResult<Friends> }) {
  const [typed, setTyped] = useState("");
  if (!chats.data || !friends.data) {
    return (
      <div className="px-4">
        {chats.isError || friends.isError ? (
          <LoadError message="Couldn't load your messages." onRetry={() => void Promise.all([chats.refetch(), friends.refetch()])} />
        ) : (
          <Loading label="Loading messages…" />
        )}
      </div>
    );
  }
  const online = new Set(friends.data.friends.filter((friend) => friend.online).map(({ username }) => username));
  const started = new Set(chats.data.flatMap(({ person }) => person?.username ?? []));
  const others = friends.data.friends.filter(({ username }) => !started.has(username));
  const isLong = chats.data.length + others.length > LONG;
  const text = isLong ? typed.trim().replace(/^@/, "").toLowerCase() : "";
  const fits = ({ name, username }: Person) => name.toLowerCase().includes(text) || username.includes(text);
  const [shownChats, shownOthers] = [chats.data.filter(({ person, group }) => (person ? fits(person) : group?.name.toLowerCase().includes(text))), others.filter(fits)];
  if (chats.data.length + others.length === 0) {
    return (
      <div className="px-4 py-12 text-center text-sm text-muted-foreground">
        <p className="mb-4">Add a friend to send them messages.</p>
        <Button asChild size="sm" variant="outline">
          <Link to="/friends">Find friends</Link>
        </Button>
      </div>
    );
  }
  return (
    <>
      {isLong && (
        <div className="p-3 pb-1">
          <Input type="search" aria-label="Search your chats and friends" placeholder="Search" value={typed} onChange={(event) => setTyped(event.target.value)} className="h-8" />
        </div>
      )}
      {shownChats.length > 0 && (
        <ul aria-label="Chats" className="p-2">
          {shownChats.map(({ person, group, unread, muted, last }) => (
            <Row
              key={person?.username ?? group?.id}
              person={person}
              group={group}
              online={person !== null && online.has(person.username)}
              strong={unread > 0 && !muted}
              muted={muted}
              detail={last ? senderOf(last, group !== null) + describe(last) : "New group"}
              side={
                last && (
                  <>
                    <time dateTime={last.sentAt} className="text-[0.6875rem] text-muted-foreground tabular-nums">
                      {formatDate(last.sentAt) === "Today" ? formatTime(last.sentAt) : new Date(last.sentAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                    </time>
                    {unread > 0 && <Count count={unread} quiet={muted} />}
                  </>
                )
              }
            />
          ))}
        </ul>
      )}
      {shownOthers.length > 0 && (
        <section className="p-2">
          <h2 className="px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground">Start a chat</h2>
          <ul>
            {shownOthers.map((person) => (
              <Row key={person.username} person={person} online={person.online} detail={`@${person.username}`} />
            ))}
          </ul>
        </section>
      )}
      {shownChats.length + shownOthers.length === 0 && <p className="px-4 py-8 text-center text-sm text-muted-foreground">Nobody matches that.</p>}
    </>
  );
}

const senderOf = ({ mine, from }: NonNullable<DirectChatSummary["last"]>, isGroup: boolean) => (mine ? "You: " : isGroup && from ? `${from}: ` : "");

interface RowProps {
  /** One of the two. */
  person: Person | null;
  group?: GroupRef | null;
  online: boolean;
  detail: string;
  /** Stands out, because there is something new. */
  strong?: boolean;
  muted?: boolean;
  side?: ReactNode;
}

function Row({ person, group, online, detail, strong = false, muted = false, side }: RowProps) {
  const className = "flex items-center gap-3 rounded-lg px-2 py-2 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50";
  const activeProps = { className: "bg-accent" };
  const content = (
    <>
      {person ? (
        <span className="relative shrink-0">
          <Avatar name={person.name} border={person.border} picture={person.avatar} className="size-9 text-sm" />
          {online && (
            <span className="absolute right-0 bottom-0 size-2.5 rounded-full bg-online ring-2 ring-card">
              <span className="sr-only">Online</span>
            </span>
          )}
        </span>
      ) : (
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted">
          <Users aria-hidden className="size-4" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className={cn("block truncate text-sm", strong ? "font-semibold" : "font-medium")}>
          {person?.name ?? group?.name}
          {muted && (
            <>
              <BellOff aria-hidden className="ml-1.5 inline size-3 text-muted-foreground" />
              <span className="sr-only"> (muted)</span>
            </>
          )}
        </span>
        <span className={cn("block truncate text-xs", strong ? "font-medium text-foreground" : "text-muted-foreground")}>{detail}</span>
      </span>
      {side && <span className="flex shrink-0 flex-col items-end gap-1">{side}</span>}
    </>
  );
  return (
    <li>
      {person ? (
        <Link to="/messages/$username" params={{ username: person.username }} className={className} activeProps={activeProps}>
          {content}
        </Link>
      ) : (
        group && (
          <Link to="/messages/group/$id" params={{ id: group.id }} className={className} activeProps={activeProps}>
            {content}
          </Link>
        )
      )}
    </li>
  );
}
