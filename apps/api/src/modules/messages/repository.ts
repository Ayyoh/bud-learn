import { type NoteInput, PINS_MAX, type ReactionFace } from "@budlearn/contracts";
import { and, asc, count, desc, eq, exists, gt, ilike, inArray, isNotNull, isNull, lt, ne, not, notInArray, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { CHANNEL } from "../../infra/db/changes.ts";
import type { Database, Transaction } from "../../infra/db/client.ts";
import { calendarNote, directMessage, messageCopy, messagePictureKey, messageReaction, mutedPerson, sessionMember, sharedSet, studyGroupMember } from "../../infra/db/schema.ts";

export { messagePictureKey };
export type StoredMessage = typeof directMessage.$inferSelect;
/** Between two students, or in a group after the moment the student joined it. */
export type Place = { personId: string } | { groupId: string; from: number };
/** Whom a new message is for. */
export type Destination = { toId: string } | { groupId: string };

export function createMessageRepository(db: Database) {
  const inPlace = (userId: string, place: Place) =>
    "groupId" in place
      ? and(eq(directMessage.groupId, place.groupId), gt(directMessage.position, place.from))
      : or(
          and(eq(directMessage.userId, userId), eq(directMessage.toId, place.personId)),
          and(eq(directMessage.userId, place.personId), eq(directMessage.toId, userId)),
        );
  const unreadBy = (userId: string) => and(eq(directMessage.toId, userId), isNull(directMessage.readAt));
  /** Leaves out what those students sent. */
  const notBy = (userIds: string[]) => (userIds.length > 0 ? notInArray(directMessage.userId, userIds) : undefined);

  const isSession = and(isNotNull(directMessage.sessionStart), gt(sql`${directMessage.sessionStart} + make_interval(mins => ${directMessage.sessionMinutes})`, sql`now()`));
  const isPinned = and(isNotNull(directMessage.pinnedAt), isNull(directMessage.deletedAt));

  return {
    /** The last message with each person, the latest first. */
    async latest(userId: string) {
      const mine = db
        .select({
          personId: sql<string>`case when ${directMessage.userId} = ${userId} then ${directMessage.toId} else ${directMessage.userId} end`.as("person_id"),
          id: directMessage.id,
          position: directMessage.position,
        })
        .from(directMessage)
        .where(and(isNull(directMessage.groupId), or(eq(directMessage.userId, userId), eq(directMessage.toId, userId))))
        .as("mine");
      const last = db.selectDistinctOn([mine.personId]).from(mine).orderBy(mine.personId, desc(mine.position)).as("last");
      return db
        .select({ personId: last.personId, message: directMessage })
        .from(last)
        .innerJoin(directMessage, eq(directMessage.id, last.id))
        .orderBy(desc(directMessage.position));
    },

    /** The last message in each of the student's groups that they can see, without those of `hidden`. */
    async latestInGroups(userId: string, hidden: string[]): Promise<Map<string, StoredMessage>> {
      const rows = await db
        .selectDistinctOn([directMessage.groupId], { groupId: studyGroupMember.groupId, message: directMessage })
        .from(studyGroupMember)
        .innerJoin(directMessage, and(eq(directMessage.groupId, studyGroupMember.groupId), gt(directMessage.position, studyGroupMember.fromPosition)))
        .where(and(eq(studyGroupMember.userId, userId), notBy(hidden)))
        .orderBy(directMessage.groupId, desc(directMessage.position));
      return new Map(rows.map(({ groupId, message }) => [groupId, message]));
    },

    /** How many messages from each person the student hasn't read. */
    async unread(userId: string): Promise<Map<string, number>> {
      const rows = await db
        .select({ fromId: directMessage.userId, count: count() })
        .from(directMessage)
        .where(and(unreadBy(userId), isNull(directMessage.deletedAt)))
        .groupBy(directMessage.userId);
      return new Map(rows.map((row) => [row.fromId, row.count]));
    },

    /** The same for each group. */
    async unreadInGroups(userId: string, hidden: string[]): Promise<Map<string, number>> {
      const rows = await db
        .select({ groupId: studyGroupMember.groupId, count: count() })
        .from(studyGroupMember)
        .innerJoin(directMessage, and(eq(directMessage.groupId, studyGroupMember.groupId), gt(directMessage.position, studyGroupMember.readPosition)))
        .where(and(eq(studyGroupMember.userId, userId), ne(directMessage.userId, userId), isNull(directMessage.deletedAt), notBy(hidden)))
        .groupBy(studyGroupMember.groupId);
      return new Map(rows.map((row) => [row.groupId, row.count]));
    },

    /** Messages in one place, newest first. */
    history: (userId: string, place: Place, { before, limit, hidden }: { before: number | null; limit: number; hidden: string[] }) =>
      db
        .select()
        .from(directMessage)
        .where(and(inPlace(userId, place), notBy(hidden), before === null ? undefined : lt(directMessage.position, before)))
        .orderBy(desc(directMessage.position))
        .limit(limit),

    /** The messages that come after a position, oldest first. */
    historyAfter: (userId: string, place: Place, { after, limit, hidden }: { after: number; limit: number; hidden: string[] }) =>
      db
        .select()
        .from(directMessage)
        .where(and(inPlace(userId, place), notBy(hidden), gt(directMessage.position, after)))
        .orderBy(asc(directMessage.position))
        .limit(limit),

    /** Messages that say or are called `words`, newest first. */
    search(userId: string, place: Place, words: string, { limit, hidden }: { limit: number; hidden: string[] }) {
      const pattern = `%${words.replace(/[\\%_]/g, "\\$&")}%`;
      const parts = [directMessage.text, directMessage.setTitle, sql`${directMessage.extra}->>'question'`, sql`${directMessage.extra}->>'text'`];
      return db
        .select()
        .from(directMessage)
        .where(
          and(
            inPlace(userId, place),
            notBy(hidden),
            isNull(directMessage.deletedAt),
            or(isNull(directMessage.bud), eq(directMessage.bud, "done")),
            or(...parts.map((part) => ilike(part, pattern))),
          ),
        )
        .orderBy(desc(directMessage.position))
        .limit(limit);
    },

    /** The study sessions that aren't over, the soonest first. */
    sessions: (userId: string, place: Place, { limit, hidden }: { limit: number; hidden: string[] }) =>
      db
        .select()
        .from(directMessage)
        .where(and(inPlace(userId, place), notBy(hidden), isSession))
        .orderBy(asc(directMessage.sessionStart))
        .limit(limit),

    /** The latest pinned first. */
    pinned: (userId: string, place: Place, hidden: string[]) =>
      db
        .select()
        .from(directMessage)
        .where(and(inPlace(userId, place), notBy(hidden), isPinned))
        .orderBy(desc(directMessage.pinnedAt))
        .limit(PINS_MAX),

    async pin(id: string, userId: string, place: Place): Promise<void> {
      await db.transaction(async (tx) => {
        await tx.update(directMessage).set({ pinnedAt: new Date() }).where(and(eq(directMessage.id, id), isNull(directMessage.deletedAt)));
        const tooMany = tx
          .select({ id: directMessage.id })
          .from(directMessage)
          .where(and(inPlace(userId, place), isPinned))
          .orderBy(desc(directMessage.pinnedAt))
          .offset(PINS_MAX);
        await tx.update(directMessage).set({ pinnedAt: null }).where(inArray(directMessage.id, tooMany));
      });
    },
    async unpin(id: string): Promise<void> {
      await db.update(directMessage).set({ pinnedAt: null }).where(eq(directMessage.id, id));
    },

    /** False when it was taken back in the meantime. */
    async edit(id: string, text: string): Promise<boolean> {
      const rows = await db
        .update(directMessage)
        .set({ text, editedAt: new Date() })
        .where(and(eq(directMessage.id, id), isNull(directMessage.deletedAt)))
        .returning({ id: directMessage.id });
      return rows.length > 0;
    },

    /** Who comes to these study sessions. */
    async sessionMembers(messageIds: string[]) {
      return messageIds.length > 0 ? db.select().from(sessionMember).where(inArray(sessionMember.messageId, messageIds)) : [];
    },

    /** Puts someone down for a study session, with a reminder in their planner. Doing it again changes nothing. */
    async joinSession(tx: Transaction, messageId: string, userId: string, reminder: NoteInput): Promise<void> {
      const rows = await tx.insert(sessionMember).values({ messageId, userId }).onConflictDoNothing().returning({ userId: sessionMember.userId });
      if (rows.length > 0) await tx.insert(calendarNote).values({ ...reminder, userId, sessionId: messageId });
    },
    async leaveSession(tx: Transaction, messageId: string, userId: string): Promise<void> {
      await tx.delete(sessionMember).where(and(eq(sessionMember.messageId, messageId), eq(sessionMember.userId, userId)));
      await tx.delete(calendarNote).where(and(eq(calendarNote.sessionId, messageId), eq(calendarNote.userId, userId)));
    },

    /** The quizzes and decks that were sent to a group and still exist, newest first, each once. */
    async sets(groupId: string, hidden: string[], limit: number): Promise<StoredMessage[]> {
      const once = db
        .selectDistinctOn([directMessage.setId], { id: directMessage.id })
        .from(directMessage)
        .where(and(eq(directMessage.groupId, groupId), isNotNull(directMessage.setId), notBy(hidden)))
        .orderBy(directMessage.setId, desc(directMessage.position));
      return db.select().from(directMessage).where(inArray(directMessage.id, once)).orderBy(desc(directMessage.position)).limit(limit);
    },

    async find(id: string): Promise<StoredMessage | null> {
      const [row] = await db.select().from(directMessage).where(eq(directMessage.id, id));
      return row ?? null;
    },

    /** These messages, by id. */
    async byIds(ids: string[]): Promise<Map<string, StoredMessage>> {
      const rows = ids.length > 0 ? await db.select().from(directMessage).where(inArray(directMessage.id, ids)) : [];
      return new Map(rows.map((row) => [row.id, row]));
    },

    /** People whose messages stay quiet for the student. */
    async muted(userId: string): Promise<Set<string>> {
      const rows = await db.select({ personId: mutedPerson.personId }).from(mutedPerson).where(eq(mutedPerson.userId, userId));
      return new Set(rows.map(({ personId }) => personId));
    },

    async mute(userId: string, personId: string, muted: boolean): Promise<void> {
      if (muted) await db.insert(mutedPerson).values({ userId, personId }).onConflictDoNothing();
      else await db.delete(mutedPerson).where(and(eq(mutedPerson.userId, userId), eq(mutedPerson.personId, personId)));
    },

    async reactions(messageIds: string[]) {
      return messageIds.length > 0 ? db.select().from(messageReaction).where(inArray(messageReaction.messageId, messageIds)) : [];
    },

    async copies(messageIds: string[]) {
      return messageIds.length > 0 ? db.select().from(messageCopy).where(inArray(messageCopy.messageId, messageIds)) : [];
    },

    /** The quizzes and decks among `setIds` that wait for an answer of whoever got them, by set. */
    async waiting(userId: string, setIds: string[]): Promise<Map<string, string>> {
      if (setIds.length === 0) return new Map();
      const rows = await db
        .select({ id: sharedSet.id, setId: sharedSet.setId })
        .from(sharedSet)
        .where(and(eq(sharedSet.userId, userId), inArray(sharedSet.setId, setIds)));
      return new Map(rows.map(({ id, setId }) => [setId, id]));
    },

    sentSince: async (tx: Transaction, userId: string, since: Date, withPicture = false) =>
      (
        await tx
          .select({ count: count() })
          .from(directMessage)
          .where(and(eq(directMessage.userId, userId), gt(directMessage.createdAt, since), isNull(directMessage.bud), withPicture ? isNotNull(directMessage.picture) : undefined))
      )[0]?.count ?? 0,

    /** Sending the same one again changes nothing, and gives false. */
    async add(tx: Transaction, row: Omit<typeof directMessage.$inferInsert, "position">): Promise<boolean> {
      return (await tx.insert(directMessage).values(row).onConflictDoNothing().returning({ id: directMessage.id })).length > 0;
    },

    /** Fills in an answer from Bud, unless it was taken back in the meantime. */
    async answer(id: string, bud: "done" | "failed", text: string): Promise<void> {
      await db.update(directMessage).set({ bud, text }).where(and(eq(directMessage.id, id), isNull(directMessage.deletedAt)));
    },

    /**
     * Empties a message, and takes back the quiz or deck in it unless another message still offers that. Null when it isn't
     * theirs, and otherwise where its picture is kept, if it had one.
     */
    async clear(userId: string, id: string): Promise<{ pictureKey: string | null } | null> {
      return db.transaction(async (tx) => {
        const [before] = await tx
          .select()
          .from(directMessage)
          .where(and(eq(directMessage.id, id), eq(directMessage.userId, userId)))
          .for("update");
        if (!before) return null;
        await tx
          .update(directMessage)
          .set({ deletedAt: new Date(), text: "", setId: null, setKind: null, setTitle: "", setScore: null, extra: null, picture: null, replyToId: null, isGroupQuiz: false, sessionStart: null, sessionMinutes: null, editedAt: null, pinnedAt: null })
          .where(eq(directMessage.id, id));
        await tx.delete(messageReaction).where(eq(messageReaction.messageId, id));
        await tx.delete(messageCopy).where(eq(messageCopy.messageId, id));
        // A session that is called off needs no reminders.
        await tx.delete(sessionMember).where(eq(sessionMember.messageId, id));
        await tx.delete(calendarNote).where(eq(calendarNote.sessionId, id));
        if (before.setId && before.toId) {
          const other = alias(directMessage, "other");
          const offered = tx.select({ id: other.id }).from(other).where(and(eq(other.setId, before.setId), eq(other.toId, before.toId)));
          await tx.delete(sharedSet).where(and(eq(sharedSet.setId, before.setId), eq(sharedSet.userId, before.toId), not(exists(offered))));
        }
        return { pictureKey: before.picture && messagePictureKey(userId, before.picture.id) };
      });
    },

    async react(messageId: string, userId: string, face: ReactionFace | null): Promise<void> {
      if (face === null) {
        await db.delete(messageReaction).where(and(eq(messageReaction.messageId, messageId), eq(messageReaction.userId, userId)));
        return;
      }
      await db
        .insert(messageReaction)
        .values({ messageId, userId, face })
        .onConflictDoUpdate({ target: [messageReaction.messageId, messageReaction.userId], set: { face } });
    },

    async markRead(userId: string, fromId: string): Promise<void> {
      await db
        .update(directMessage)
        .set({ readAt: new Date() })
        .where(and(unreadBy(userId), eq(directMessage.userId, fromId)));
    },

    async markAdded(tx: Transaction, toId: string, setId: string): Promise<void> {
      await tx
        .update(directMessage)
        .set({ setAdded: true })
        .where(and(eq(directMessage.toId, toId), eq(directMessage.setId, setId)));
    },

    /** False when they have a copy already. */
    async addCopy(tx: Transaction, messageId: string, userId: string): Promise<boolean> {
      const rows = await tx.insert(messageCopy).values({ messageId, userId }).onConflictDoNothing().returning({ userId: messageCopy.userId });
      return rows.length > 0;
    },

    /**
     * Notes which quiz someone takes together with the group. False when they have one, or finished it. Someone who deleted
     * theirs before finishing can start again.
     */
    async startQuiz(tx: Transaction, messageId: string, userId: string, setId: string): Promise<boolean> {
      const rows = await tx
        .insert(messageCopy)
        .values({ messageId, userId, setId })
        .onConflictDoUpdate({
          target: [messageCopy.messageId, messageCopy.userId],
          set: { setId },
          setWhere: and(isNull(messageCopy.setId), isNull(messageCopy.score)),
        })
        .returning({ userId: messageCopy.userId });
      return rows.length > 0;
    },

    /** Only the first result counts. */
    async recordScore(tx: Transaction, { userId, quizId, score }: { userId: string; quizId: string; score: number }): Promise<void> {
      await tx
        .update(messageCopy)
        .set({ score })
        .where(and(eq(messageCopy.setId, quizId), eq(messageCopy.userId, userId), isNull(messageCopy.score)));
    },

    /** Says something to the open pages of these students, without keeping it. */
    async signal(userIds: string[], name: string, data: string): Promise<void> {
      await Promise.all(userIds.map((id) => db.execute(sql`select pg_notify(${CHANNEL}, ${`${name} ${id} ${data}`})`)));
    },
  };
}

export type MessageRepository = ReturnType<typeof createMessageRepository>;
