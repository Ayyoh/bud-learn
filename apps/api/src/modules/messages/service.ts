import {
  achievements,
  asksBud,
  type ChatTarget,
  DIRECT_MESSAGES_PER_MINUTE,
  DIRECT_MESSAGES_SHOWN,
  type DirectChat,
  type DirectChatSummary,
  type DirectMessage,
  MESSAGE_PICTURE_MAX_SIDE,
  MESSAGE_PICTURES_PER_DAY,
  type MessagePreview,
  type ReactionFace,
  reactionFaces,
  type SendDirectMessage,
  type SendPicture,
  type SentExtra,
  type SetKind,
  TYPING,
  type Typing,
} from "@budlearn/contracts";
import { AppError, notFound } from "../../core/errors.ts";
import type { Database, Transaction } from "../../infra/db/client.ts";
import { lockStudent } from "../../infra/db/locks.ts";
import type { FileStorage } from "../../infra/storage/storage.ts";
import type { FriendService } from "../friends/index.ts";
import type { GroupService } from "../groups/index.ts";
import type { PeopleService } from "../people/index.ts";
import { PICTURE_TYPE, shrinkPicture } from "../pictures/index.ts";
import type { GroupTurn, GroupTutor } from "../tutor/index.ts";
import { type Destination, messagePictureKey, type MessageRepository, type Place, type StoredMessage } from "./repository.ts";

interface MessageDependencies {
  db: Pick<Database, "transaction">;
  messages: MessageRepository;
  friends: FriendService;
  groups: GroupService;
  people: PeopleService;
  answerGroup: GroupTutor;
  storage: FileStorage;
}

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** An answer that takes longer than this was lost, such as when the server stopped. */
const ANSWER_LOST_MS = 5 * MINUTE;
/** How much of the chat Bud reads before answering. */
const READ_BY_BUD = 10;
/** Of a message that is answered, only its beginning shows. */
const QUOTE_LENGTH = 200;
/** Quizzes and decks shown of a group. */
const SETS_SHOWN = 50;

/** What a new message holds. */
interface Content {
  id?: string;
  text?: string;
  set?: { id: string; kind: SetKind; title: string; score: number | null };
  extra?: SentExtra;
  picture?: NonNullable<StoredMessage["picture"]>;
  replyToId?: string | null;
}

/** What a message holds, in words. */
export function inWords({ text, setKind, setTitle, extra }: StoredMessage): string {
  if (setKind) return `${setKind === "quiz" ? "Quiz" : "Flashcards"}: ${setTitle}`;
  if (extra?.type === "answer") return `Tutor answer: ${extra.question}\n\n${extra.text}`;
  if (extra?.type === "achievement") return `Achievement: ${achievements.find(({ key }) => key === extra.key)?.title ?? extra.key}`;
  return text;
}

const gone = () => notFound("This message isn't there anymore.");

export function createMessageService({ db, messages, friends, groups, people, answerGroup, storage }: MessageDependencies) {
  /** Someone the student can have messages with. A block, whoever set it, hides all of them from both. */
  async function findPerson(userId: string, username: string): Promise<string> {
    const id = await friends.find(userId, username);
    if (id === userId) throw new AppError("bad_request", "This is your own username.");
    if ((await friends.apart(userId)).has(id)) throw notFound("You blocked them. Unblock them to see your messages.");
    return id;
  }

  /** A message in short. `name` is of whoever sent it. */
  const preview = (userId: string, message: StoredMessage, name: string): MessagePreview => ({
    mine: message.userId === userId && message.bud === null,
    from: message.bud ? "Bud" : name,
    // An answer from Bud can have markup, which would only be in the way here.
    text: (message.bud ? message.text.replace(/[*_`#$]+/g, "") : message.text).slice(0, QUOTE_LENGTH),
    set: message.setKind && { kind: message.setKind, title: message.setTitle, score: message.setScore },
    extra: message.extra?.type ?? null,
    picture: message.picture !== null,
    deleted: message.deletedAt !== null,
  });

  /** Nothing refers to it anymore, so failing to delete it only wastes a little space. */
  const discard = (key: string) => storage.delete(key).catch((error: unknown) => console.error("Couldn't delete a picture", error));

  /** Messages as the student sees them, all from one place. */
  async function show(userId: string, rows: StoredMessage[], canWrite = true): Promise<DirectMessage[]> {
    const ids = rows.map(({ id }) => id);
    const groupId = rows[0]?.groupId ?? null;
    const [reactions, copies, waiting, apart, members, answered] = await Promise.all([
      messages.reactions(ids),
      messages.copies(ids),
      messages.waiting(userId, rows.flatMap(({ setId, toId }) => (setId && toId === userId ? [setId] : []))),
      friends.apart(userId),
      groupId ? groups.members(groupId) : [],
      messages.byIds(rows.flatMap(({ replyToId }) => replyToId ?? [])),
    ]);
    // Someone who joined later doesn't see what was said before, not even in an answer to it.
    const from = members.find(({ personId }) => personId === userId)?.fromPosition ?? 0;
    const quoted = [...answered.values()].filter((message) => message.position > from && !apart.has(message.userId));
    const quotes = new Map((await people.withPeople(quoted.map((message) => ({ personId: message.userId, message })))).map(({ person, message }) => [message.id, { id: message.id, ...preview(userId, message, person.name) }]));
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
      const { id, text, setId, setKind, setTitle, setScore, setAdded, extra, picture, replyToId, deletedAt, createdAt } = message;
      const mine = message.userId === userId && message.bud === null;
      const isLost = message.bud === "thinking" && Date.now() - createdAt.getTime() > ANSWER_LOST_MS;
      const faces = reactions.filter((reaction) => reaction.messageId === id && !apart.has(reaction.userId));
      const copied = copies.filter((copy) => copy.messageId === id);
      const addedBy = groupId ? copied.length : Number(setAdded);
      const added = groupId && !mine ? copied.some((copy) => copy.userId === userId) : addedBy > 0;
      return {
        id,
        mine,
        from: { username, name, border, avatar },
        bud: isLost ? "failed" : message.bud,
        text: isLost ? "Bud couldn't answer. Ask again." : text,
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
        picture: picture && { width: picture.width, height: picture.height },
        replyTo: (replyToId && quotes.get(replyToId)) || null,
        reactions: reactionFaces.flatMap((face) => {
          const those = faces.filter((reaction) => reaction.face === face);
          return those.length > 0 ? [{ face, count: those.length, mine: those.some((reaction) => reaction.userId === userId) }] : [];
        }),
        seenBy: mine && !deletedAt ? seenBy(message) : 0,
        deleted: deletedAt !== null,
        canDelete: message.userId === userId && !deletedAt,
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

  /** Saves a message, unless there are too many at once. False when it was saved before. */
  async function post(tx: Transaction, userId: string, to: Destination, content: Content): Promise<boolean> {
    const { id = crypto.randomUUID(), text = "", set, extra, picture, replyToId = null } = content;
    await lockStudent(tx, userId, "messages");
    if ((await messages.sentSince(tx, userId, new Date(Date.now() - MINUTE))) >= DIRECT_MESSAGES_PER_MINUTE) {
      throw new AppError("rate_limited", "That's a lot of messages at once. Wait a minute and try again.");
    }
    if (picture && (await messages.sentSince(tx, userId, new Date(Date.now() - DAY), true)) >= MESSAGE_PICTURES_PER_DAY) {
      throw new AppError("rate_limited", `You can send ${MESSAGE_PICTURES_PER_DAY} pictures a day. Try again tomorrow.`);
    }
    if ("groupId" in to) {
      await groups.lock(tx, to.groupId);
      await groups.membership(userId, to.groupId, tx);
    }
    return messages.add(tx, {
      id,
      userId,
      ...to,
      text,
      replyToId,
      ...(set && { setId: set.id, setKind: set.kind, setTitle: set.title, setScore: set.score }),
      ...(extra && { extra }),
      ...(picture && { picture }),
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

  async function fileOf({ picture, userId }: StoredMessage): Promise<Uint8Array<ArrayBuffer>> {
    const content = picture && (await storage.get(messagePictureKey(userId, picture.id)));
    if (!content) throw gone();
    return content;
  }

  /** The message an answer is to, if it is still there and in the same place. */
  async function answeredBy(userId: string, to: Destination, replyTo: string | null): Promise<string | null> {
    if (!replyTo) return null;
    const message = await reach(userId, replyTo).catch((error: unknown) => {
      if (error instanceof AppError) return null;
      throw error;
    });
    if (!message) return null;
    const isHere = "groupId" in to ? message.groupId === to.groupId : message.toId === to.toId || (message.toId === userId && message.userId === to.toId);
    return isHere ? message.id : null;
  }

  /** What Bud reads: a question in a group, and what everyone who is in it now could see before it. */
  async function readForBud(userId: string, groupId: string, questionId: string): Promise<GroupTurn[]> {
    const question = await messages.find(questionId);
    if (!question || question.deletedAt) throw gone();
    const [apart, members] = await Promise.all([friends.apart(userId), groups.members(groupId)]);
    const place = { groupId, from: Math.max(...members.map(({ fromPosition }) => fromPosition)) };
    const before = await messages.history(userId, place, { before: question.position, limit: READ_BY_BUD, hidden: [...apart] });
    const answered = question.replyToId ? await messages.find(question.replyToId) : null;
    if (answered && answered.position > place.from && !before.some(({ id }) => id === answered.id)) before.push(answered);
    const read = [...before.reverse(), question].filter(({ deletedAt, bud }) => !deletedAt && (bud === null || bud === "done"));
    return Promise.all(
      read.map(async (message): Promise<GroupTurn> => {
        const isAsked = message.id === question.id || message.id === answered?.id;
        const file = message.picture && isAsked ? await storage.get(messagePictureKey(message.userId, message.picture.id)) : null;
        const words = message.setKind || message.extra ? `[${inWords(message)}]` : message.text;
        return {
          by: message.bud ? "bud" : message.userId === userId ? "asker" : "other",
          text: message.picture && !file ? `[A picture] ${words}` : words,
          ...(file && { picture: file }),
        };
      }),
    );
  }

  async function answerAsBud(userId: string, groupId: string, questionId: string, answerId: string): Promise<void> {
    const { ok, text } = await answerGroup(userId, await readForBud(userId, groupId, questionId));
    await messages.answer(answerId, ok ? "done" : "failed", text);
  }

  /** Sends what the student wrote. In a group, that can ask Bud something too. False when it was sent before. */
  async function write(userId: string, to: Destination, content: Content & { id: string; text: string }): Promise<boolean> {
    const answerId = "groupId" in to && asksBud(content.text) ? crypto.randomUUID() : null;
    const isNew = await db.transaction(async (tx) => {
      const added = await post(tx, userId, to, content);
      // It shows at once that Bud is thinking.
      if (added && answerId) await messages.add(tx, { id: answerId, userId, ...to, bud: "thinking", replyToId: content.id });
      return added;
    });
    if (isNew && answerId && "groupId" in to) {
      // Nobody waits for this: everyone in the group sees the answer when it is there.
      void answerAsBud(userId, to.groupId, content.id, answerId).catch(async (error: unknown) => {
        console.error("Bud's answer in a group was lost:", error instanceof Error ? error.message : error);
        await messages.answer(answerId, "failed", "Bud couldn't answer. Ask again.").catch(() => {});
      });
    }
    return isNew;
  }

  return {
    /** Everyone the student has messages with, also those who are no longer friends, and all their groups. */
    async list(userId: string): Promise<DirectChatSummary[]> {
      const apart = await friends.apart(userId);
      const [latest, unread, own, inGroups, unreadInGroups, muted] = await Promise.all([
        messages.latest(userId),
        messages.unread(userId),
        groups.ofStudent(userId),
        messages.latestInGroups(userId, [...apart]),
        messages.unreadInGroups(userId, [...apart]),
        messages.muted(userId),
      ]);
      const withPeople = await people.withPeople(latest.filter(({ personId }) => !apart.has(personId)));
      const names = await people.find([...inGroups.values()].map(({ userId: fromId }) => fromId));
      const last = (message: StoredMessage, from: string): NonNullable<DirectChatSummary["last"]> => ({
        ...preview(userId, message, from),
        sentAt: message.createdAt.toISOString(),
      });
      const chats = [
        ...withPeople.map(({ person, personId, message }) => ({
          position: message.position,
          chat: { person, group: null, unread: unread.get(personId) ?? 0, muted: muted.has(personId), last: last(message, person.name) },
        })),
        ...own.map(({ groupId, name, muted: isMuted }) => {
          const message = inGroups.get(groupId);
          return {
            // A group without messages is there to be written in, so it comes first.
            position: message?.position ?? Infinity,
            chat: {
              person: null,
              group: { id: groupId, name },
              unread: unreadInGroups.get(groupId) ?? 0,
              muted: isMuted,
              last: message ? last(message, names.get(message.userId)?.name ?? "") : null,
            },
          };
        }),
      ];
      return chats.sort((a, b) => (a.position === b.position ? 0 : b.position - a.position)).map(({ chat }) => chat);
    },

    async open(userId: string, username: string, before: number | null): Promise<DirectChat> {
      const personId = await findPerson(userId, username);
      const [found, friendIds, muted] = await Promise.all([people.find([personId]), friends.friendIds(userId), messages.muted(userId)]);
      const person = found.get(personId);
      if (!person) throw notFound();
      const canWrite = friendIds.has(personId);
      return { person, group: null, canWrite, muted: muted.has(personId), ...(await page(userId, { personId }, before, canWrite)) };
    },

    async openGroup(userId: string, groupId: string, before: number | null): Promise<DirectChat> {
      const { name, fromPosition, muted } = await groups.membership(userId, groupId);
      return { person: null, group: { id: groupId, name }, canWrite: true, muted, ...(await page(userId, { groupId, from: fromPosition }, before, true)) };
    },

    /** The quizzes and decks sent to a group, also from before the student joined. */
    async sets(userId: string, groupId: string): Promise<DirectMessage[]> {
      await groups.membership(userId, groupId);
      return show(userId, await messages.sets(groupId, [...(await friends.apart(userId))], SETS_SHOWN));
    },

    async send(userId: string, target: ChatTarget, { id, text, replyTo }: SendDirectMessage): Promise<void> {
      const to = await destination(userId, target);
      await write(userId, to, { id, text, replyToId: await answeredBy(userId, to, replyTo) });
    },

    async sendPicture(userId: string, target: ChatTarget, file: File, { id, text, replyTo }: SendPicture): Promise<void> {
      const to = await destination(userId, target);
      const { content, width, height } = await shrinkPicture(new Uint8Array(await file.arrayBuffer()), MESSAGE_PICTURE_MAX_SIDE);
      const picture = { id: crypto.randomUUID(), width, height };
      const key = messagePictureKey(userId, picture.id);
      await storage.put(key, content, PICTURE_TYPE);
      let isNew = false;
      try {
        isNew = await write(userId, to, { id, text, picture, replyToId: await answeredBy(userId, to, replyTo) });
      } finally {
        if (!isNew) await discard(key);
      }
    },

    /** The picture in a message the student can see. */
    async picture(userId: string, id: string): Promise<Uint8Array<ArrayBuffer>> {
      const message = await reach(userId, id);
      const { picture, userId: fromId, toId } = message;
      const apart = await friends.apart(userId);
      if (!picture || apart.has(fromId) || (toId && apart.has(toId))) throw gone();
      return fileOf(message);
    },
    fileOf,

    /** Whether new messages from someone or in a group stay quiet. They still arrive. */
    async mute(userId: string, target: ChatTarget, muted: boolean): Promise<void> {
      if ("groupId" in target) return groups.mute(userId, target.groupId, muted);
      await messages.mute(userId, await findPerson(userId, target.username), muted);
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

    /** Takes back one of the student's own messages, or an answer from Bud they asked for. It goes for everyone. */
    async remove(userId: string, id: string): Promise<void> {
      const cleared = await messages.clear(userId, id);
      if (!cleared) throw gone();
      if (cleared.pictureKey) await discard(cleared.pictureKey);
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
