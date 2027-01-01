import { and, asc, count, eq, inArray, isNotNull, sql } from "drizzle-orm";
import type { Database, Transaction } from "../../infra/db/client.ts";
import { calendarNote, directMessage, messagePictureKey, sessionMember, studyGroup, studyGroupMember } from "../../infra/db/schema.ts";

export type Membership = typeof studyGroupMember.$inferSelect & { name: string };

export function createGroupRepository(db: Database) {
  const isMember = (groupId: string, userId: string) => and(eq(studyGroupMember.groupId, groupId), eq(studyGroupMember.userId, userId));
  const selectMemberships = (from: Pick<Database, "select"> = db) =>
    from
      .select({
        groupId: studyGroupMember.groupId,
        userId: studyGroupMember.userId,
        position: studyGroupMember.position,
        fromPosition: studyGroupMember.fromPosition,
        readPosition: studyGroupMember.readPosition,
        muted: studyGroupMember.muted,
        name: studyGroup.name,
      })
      .from(studyGroupMember)
      .innerJoin(studyGroup, eq(studyGroup.id, studyGroupMember.groupId));

  return {
    /** Every group of a student, the newest first. */
    async ofStudent(userId: string): Promise<Membership[]> {
      const rows = await selectMemberships().where(eq(studyGroupMember.userId, userId));
      return rows.sort((a, b) => b.position - a.position);
    },

    async find(groupId: string, userId: string, from: Pick<Database, "select"> = db): Promise<Membership | null> {
      const [row] = await selectMemberships(from).where(isMember(groupId, userId));
      return row ?? null;
    },

    /** Longest in it first. */
    members: (groupId: string, from: Pick<Database, "select"> = db) =>
      from
        .select({ personId: studyGroupMember.userId, fromPosition: studyGroupMember.fromPosition, readPosition: studyGroupMember.readPosition })
        .from(studyGroupMember)
        .where(eq(studyGroupMember.groupId, groupId))
        .orderBy(asc(studyGroupMember.position)),

    /** How many groups each of these students is in. */
    async counts(tx: Transaction, userIds: string[]): Promise<Map<string, number>> {
      const rows = await tx
        .select({ userId: studyGroupMember.userId, count: count() })
        .from(studyGroupMember)
        .where(inArray(studyGroupMember.userId, userIds))
        .groupBy(studyGroupMember.userId);
      return new Map(rows.map((row) => [row.userId, row.count]));
    },

    /** Makes everything that changes a group take turns, so its messages are saved in the order of their positions. */
    async lock(tx: Transaction, groupId: string): Promise<void> {
      await tx.select({ id: studyGroup.id }).from(studyGroup).where(eq(studyGroup.id, groupId)).for("update");
    },

    async create(tx: Transaction, name: string): Promise<string> {
      const [row] = await tx.insert(studyGroup).values({ name }).returning({ id: studyGroup.id });
      if (!row) throw new Error("The group wasn't saved.");
      return row.id;
    },

    /** New members only see what is written from now on. */
    async add(tx: Transaction, groupId: string, userIds: string[]): Promise<void> {
      const latest = sql<number>`(select coalesce(max(${directMessage.position}), 0) from ${directMessage} where ${directMessage.groupId} = ${groupId})`;
      // One at a time, so they join in this order.
      for (const userId of userIds) {
        await tx.insert(studyGroupMember).values({ groupId, userId, fromPosition: latest, readPosition: latest }).onConflictDoNothing();
      }
    },

    async rename(groupId: string, name: string): Promise<void> {
      await db.update(studyGroup).set({ name }).where(eq(studyGroup.id, groupId));
    },

    /** They don't come to its study sessions anymore either. */
    async remove(tx: Transaction, groupId: string, userId: string): Promise<void> {
      const sessions = tx.select({ id: directMessage.id }).from(directMessage).where(and(eq(directMessage.groupId, groupId), isNotNull(directMessage.sessionStart)));
      await tx.delete(calendarNote).where(and(eq(calendarNote.userId, userId), inArray(calendarNote.sessionId, sessions)));
      await tx.delete(sessionMember).where(and(eq(sessionMember.userId, userId), inArray(sessionMember.messageId, sessions)));
      await tx.delete(studyGroupMember).where(isMember(groupId, userId));
    },

    /** Returns where the pictures that were sent in it are kept, which nothing refers to anymore. */
    async delete(tx: Transaction, groupId: string): Promise<string[]> {
      const rows = await tx
        .select({ userId: directMessage.userId, picture: directMessage.picture })
        .from(directMessage)
        .where(and(eq(directMessage.groupId, groupId), isNotNull(directMessage.picture)));
      await tx.delete(studyGroup).where(eq(studyGroup.id, groupId));
      return rows.flatMap(({ userId, picture }) => (picture ? [messagePictureKey(userId, picture.id)] : []));
    },

    async mute(groupId: string, userId: string, muted: boolean): Promise<void> {
      await db.update(studyGroupMember).set({ muted }).where(isMember(groupId, userId));
    },

    /** Never goes back, whatever order the requests arrive in. */
    async read(groupId: string, userId: string): Promise<void> {
      const latest = sql<number>`(select max(${directMessage.position}) from ${directMessage} where ${directMessage.groupId} = ${groupId})`;
      await db
        .update(studyGroupMember)
        .set({ readPosition: latest })
        .where(and(isMember(groupId, userId), sql`${studyGroupMember.readPosition} < ${latest}`));
    },
  };
}

export type GroupRepository = ReturnType<typeof createGroupRepository>;
