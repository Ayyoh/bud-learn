import {
  type ChatTarget,
  DIRECT_MESSAGES_PER_MINUTE,
  DIRECT_MESSAGES_SHOWN,
  type DirectChat,
  type DirectChatSummary,
  type DirectMessage,
  type ReactionFace,
  reactionFaces,
  type SendDirectMessage,
  type SentExtra,
  type SetKind,
  TYPING,
  type Typing,
} from "@budlearn/contracts";
import { AppError, notFound } from "../../core/errors.ts";
import type { Database, Transaction } from "../../infra/db/client.ts";
import { lockStudent } from "../../infra/db/locks.ts";
import type { FriendService } from "../friends/index.ts";
import type { GroupService } from "../groups/index.ts";
import type { PeopleService } from "../people/index.ts";
import type { Destination, MessageRepository, Place, StoredMessage } from "./repository.ts";

interface MessageDependencies {
  db: Pick<Database, "transaction">;
  messages: MessageRepository;
  friends: FriendService;
  groups: GroupService;
  people: PeopleService;
}

const MINUTE = 60_000;
/** Quizzes and decks shown of a group. */
const SETS_SHOWN = 50;

/** What a new message holds. */
interface Content {
  id?: string;
  text?: string;
  set?: { id: string; kind: SetKind; title: string; score: number | null };
  extra?: SentExtra;
}

const gone = () => notFound("This message isn't there anymore.");

export function createMessageService({ db, messages, friends, groups, people }: MessageDependencies) {
  /** Someone the student can have messages with. A block, whoever set it, hides all of them from both. */
  async function findPerson(userId: string, username: string): Promise<string> {
    const id = await friends.find(userId, username);
    if (id === userId) throw new AppError("bad_request", "This is your own username.");
    if ((await friends.apart(userId)).has(id)) throw notFound("You blocked them. Unblock them to see your messages.");
    return id;
  }

  /** Messages as the student sees them, all from one place. */
  async function show(userId: string, rows: StoredMessage[], canWrite = true): Promise<DirectMessage[]> {
    const ids = rows.map(({ id }) => id);
    const groupId = rows[0]?.groupId ?? null;
    const [reactions, copies, waiting, apart, members] = await Promise.all([
      messages.reactions(ids),
      messages.copies(ids),
      messages.waiting(userId, rows.flatMap(({ setId, toId }) => (setId && toId === userId ? [setId] : []))),
      friends.apart(userId),
      groupId ? groups.members(groupId) : [],
    ]);
    const others = groupId ? members.filter(({ personId }) => personId !== userId && !apart.has(personId)) : [];
    const partnerIds = groupId ? others.map(({ personId }) => personId) : rows.flatMap(({ userId: fromId, toId }) => [fromId, toId ?? fromId]);
    const showing = await people.showSeen([...new Set([userId, ...partnerIds])]);
    // Those who hide it themselves don't see it of others.
    const readers = showing.has(userId) ? others.filter(({ personId }) => showing.has(personId)) : [];
    const seenBy = ({ position, readAt, toId }: StoredMessage) => {
      if (groupId) return readers.filter(({ readPosition }) => readPosition >= position).length;
      return readAt && toId && showing.has(userId) && showing.has(toId) ? 1 : 0;
    };

    const shown = await people.withPeople(rows.map((message) => ({ personId: message.userId, message })));
    return shown.map(({ person: { username, name, border, avatar }, message }) => {
      const { id, text, setId, setKind, setTitle, setScore, setAdded, extra, deletedAt, createdAt } = message;
      const mine = message.userId === userId;
      const faces = reactions.filter((reaction) => reaction.messageId === id && !apart.has(reaction.userId));
      const copied = copies.filter((copy) => copy.messageId === id);
      const addedBy = groupId ? copied.length : Number(setAdded);
      const added = groupId && !mine ? copied.some((copy) => copy.userId === userId) : addedBy > 0;
      return {
        id,
        mine,
        from: { username, name, border, avatar },
        text,
        set: setKind && {
          kind: setKind,
          title: setTitle,
          score: setScore,
          added,
          addedBy,
          sharedId: !mine && canWrite && setId ? (waiting.get(setId) ?? null) : null,
          canAdd: groupId !== null && !mine && !added && setId !== null,
        },
        extra,
        reactions: reactionFaces.flatMap((face) => {
          const those = faces.filter((reaction) => reaction.face === face);
          return those.length > 0 ? [{ face, count: those.length, mine: those.some((reaction) => reaction.userId === userId) }] : [];
        }),
        seenBy: mine && !deletedAt ? seenBy(message) : 0,
        deleted: deletedAt !== null,
        sentAt: createdAt.toISOString(),
      };
    });
  }

  /** A page of messages: the latest, or those before a position. */
  async function page(userId: string, place: Place, before: number | null, canWrite: boolean) {
    const hidden = "groupId" in place ? [...(await friends.apart(userId))] : [];
    // One more than shows, to know whether there are earlier ones.
    const rows = await messages.history(userId, place, { before, limit: DIRECT_MESSAGES_SHOWN + 1, hidden });
    const shown = rows.slice(0, DIRECT_MESSAGES_SHOWN).reverse();
    return {
      messages: await show(userId, shown, canWrite),
      earlier: rows.length > DIRECT_MESSAGES_SHOWN ? (shown[0]?.position ?? null) : null,
    };
  }

  /** Where the student may write. */
  async function destination(userId: string, to: ChatTarget): Promise<Destination> {
    if ("username" in to) return { toId: await friends.friend(userId, to.username) };
    return { groupId: (await groups.membership(userId, to.groupId)).groupId };
  }

  /** Saves a message, unless there are too many at once. */
  async function post(tx: Transaction, userId: string, to: Destination, { id = crypto.randomUUID(), text = "", set, extra }: Content): Promise<void> {
    await lockStudent(tx, userId, "messages");
    if ((await messages.sentSince(tx, userId, new Date(Date.now() - MINUTE))) >= DIRECT_MESSAGES_PER_MINUTE) {
      throw new AppError("rate_limited", "That's a lot of messages at once. Wait a minute and try again.");
    }
    if ("groupId" in to) {
      await groups.lock(tx, to.groupId);
      await groups.membership(userId, to.groupId, tx);
    }
    await messages.add(tx, {
      id,
      userId,
      ...to,
      text,
      ...(set && { setId: set.id, setKind: set.kind, setTitle: set.title, setScore: set.score }),
      ...(extra && { extra }),
    });
  }

  /** A message the student can see. */
  async function reach(userId: string, id: string): Promise<StoredMessage> {
    const message = await messages.find(id);
    if (!message || message.deletedAt) throw gone();
    if (message.groupId) {
      const { fromPosition } = await groups.membership(userId, message.groupId);
      if (message.position <= fromPosition) throw gone();
    } else if (message.userId !== userId && message.toId !== userId) throw gone();
    return message;
  }

  return {
    /** Everyone the student has messages with, also those who are no longer friends, and all their groups. */
    async list(userId: string): Promise<DirectChatSummary[]> {
      const apart = await friends.apart(userId);
      const [latest, unread, own, inGroups, unreadInGroups] = await Promise.all([
        messages.latest(userId),
        messages.unread(userId),
        groups.ofStudent(userId),
        messages.latestInGroups(userId, [...apart]),
        messages.unreadInGroups(userId, [...apart]),
      ]);
      const withPeople = await people.withPeople(latest.filter(({ personId }) => !apart.has(personId)));
      const names = await people.find([...inGroups.values()].map(({ userId: fromId }) => fromId));
      const last = (message: StoredMessage, from: string): NonNullable<DirectChatSummary["last"]> => ({
        mine: message.userId === userId,
        from,
        text: message.text,
        set: message.setKind && { kind: message.setKind, title: message.setTitle, score: message.setScore },
        extra: message.extra?.type ?? null,
        deleted: message.deletedAt !== null,
        sentAt: message.createdAt.toISOString(),
      });
      const chats = [
        ...withPeople.map(({ person, personId, message }) => ({
          position: message.position,
          chat: { person, group: null, unread: unread.get(personId) ?? 0, last: last(message, person.name) },
        })),
        ...own.map(({ groupId, name }) => {
          const message = inGroups.get(groupId);
          return {
            // A group without messages is there to be written in, so it comes first.
            position: message?.position ?? Infinity,
            chat: {
              person: null,
              group: { id: groupId, name },
              unread: unreadInGroups.get(groupId) ?? 0,
              last: message ? last(message, names.get(message.userId)?.name ?? "") : null,
            },
          };
        }),
      ];
      return chats.sort((a, b) => (a.position === b.position ? 0 : b.position - a.position)).map(({ chat }) => chat);
    },

    async open(userId: string, username: string, before: number | null): Promise<DirectChat> {
      const personId = await findPerson(userId, username);
      const [found, friendIds] = await Promise.all([people.find([personId]), friends.friendIds(userId)]);
      const person = found.get(personId);
      if (!person) throw notFound();
      const canWrite = friendIds.has(personId);
      return { person, group: null, canWrite, ...(await page(userId, { personId }, before, canWrite)) };
    },

    async openGroup(userId: string, groupId: string, before: number | null): Promise<DirectChat> {
      const { name, fromPosition } = await groups.membership(userId, groupId);
      return { person: null, group: { id: groupId, name }, canWrite: true, ...(await page(userId, { groupId, from: fromPosition }, before, true)) };
    },

    /** The quizzes and decks sent to a group, also from before the student joined. */
    async sets(userId: string, groupId: string): Promise<DirectMessage[]> {
      await groups.membership(userId, groupId);
      return show(userId, await messages.sets(groupId, [...(await friends.apart(userId))], SETS_SHOWN));
    },

    async send(userId: string, target: ChatTarget, { id, text }: SendDirectMessage): Promise<void> {
      const to = await destination(userId, target);
      await db.transaction((tx) => post(tx, userId, to, { id, text }));
    },

    async read(userId: string, target: ChatTarget): Promise<void> {
      if ("username" in target) return messages.markRead(userId, await findPerson(userId, target.username));
      await groups.membership(userId, target.groupId);
      await groups.read(target.groupId, userId);
    },

    /** Tells the others that the student is typing, if they and the student both show that. */
    async typing(userId: string, target: ChatTarget): Promise<void> {
      const to = await destination(userId, target);
      const [apart, members] = await Promise.all([friends.apart(userId), "groupId" in to ? groups.members(to.groupId) : [{ personId: to.toId }]]);
      const others = members.map(({ personId }) => personId).filter((id) => id !== userId && !apart.has(id));
      const showing = await people.showSeen([userId, ...others]);
      const me = (await people.find([userId])).get(userId);
      if (!me || !showing.has(userId)) return;
      const typing: Typing = { username: me.username, name: me.name, groupId: "groupId" in to ? to.groupId : null };
      await messages.signal(others.filter((id) => showing.has(id)), TYPING, JSON.stringify(typing));
    },

    /** Takes back one of the student's own messages, for everyone. */
    async remove(userId: string, id: string): Promise<void> {
      if (!(await messages.clear(userId, id))) throw gone();
    },

    /** Puts a face on a message, or takes the student's off it. */
    async react(userId: string, id: string, face: ReactionFace | null): Promise<void> {
      const { groupId, toId, userId: fromId } = await reach(userId, id);
      if (!groupId && !(await friends.friendIds(userId)).has(fromId === userId ? (toId ?? "") : fromId)) {
        throw new AppError("conflict", "You can only do this with friends.");
      }
      await messages.react(id, userId, face);
    },

    // For features that share things, some in the same transaction as what they do.

    reach,
    destination,
    post,
    /** Shows in the chat that they took a copy of it. */
    setAdded: messages.markAdded,
    addCopy: messages.addCopy,
  };
}

export type MessageService = ReturnType<typeof createMessageService>;
