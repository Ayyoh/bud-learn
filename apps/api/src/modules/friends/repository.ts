import { and, asc, count, eq, or } from "drizzle-orm";
import type { Database, Transaction } from "../../infra/db/client.ts";
import { block, friendship } from "../../infra/db/schema.ts";

type Reader = Pick<Transaction, "select">;

export function createFriendRepository(db: Database) {
  const involves = (userId: string) => or(eq(friendship.userId, userId), eq(friendship.friendId, userId));
  const between = (one: string, other: string) =>
    or(
      and(eq(friendship.userId, one), eq(friendship.friendId, other)),
      and(eq(friendship.userId, other), eq(friendship.friendId, one)),
    );

  return {
    /** Friends and requests of a student, oldest first. */
    async list(userId: string): Promise<{ personId: string; asked: boolean; accepted: boolean }[]> {
      const rows = await db.select().from(friendship).where(involves(userId)).orderBy(asc(friendship.createdAt));
      return rows.map((row) => ({
        personId: row.userId === userId ? row.friendId : row.userId,
        asked: row.userId === userId,
        accepted: row.acceptedAt !== null,
      }));
    },

    async find(one: string, other: string, from: Reader = db) {
      return (await from.select().from(friendship).where(between(one, other)))[0] ?? null;
    },

    count: async (userId: string, from: Reader = db) =>
      (await from.select({ count: count() }).from(friendship).where(involves(userId)))[0]?.count ?? 0,

    async ask(tx: Transaction, userId: string, friendId: string): Promise<void> {
      await tx.insert(friendship).values({ userId, friendId });
    },
    async accept(tx: Transaction, one: string, other: string): Promise<void> {
      await tx.update(friendship).set({ acceptedAt: new Date() }).where(between(one, other));
    },
    async remove(tx: Transaction, one: string, other: string): Promise<void> {
      await tx.delete(friendship).where(between(one, other));
    },

    /** Whom the student blocked, newest last. */
    blocked: async (userId: string) =>
      (await db.select().from(block).where(eq(block.userId, userId)).orderBy(asc(block.createdAt))).map(({ blockedId }) => blockedId),
    /** Everyone the student blocked or was blocked by. */
    async apart(userId: string, from: Reader = db): Promise<Set<string>> {
      const rows = await from.select().from(block).where(or(eq(block.userId, userId), eq(block.blockedId, userId)));
      return new Set(rows.map((row) => (row.userId === userId ? row.blockedId : row.userId)));
    },
    async hasBlocked(userId: string, blockedId: string, from: Reader = db): Promise<boolean> {
      const rows = await from.select().from(block).where(and(eq(block.userId, userId), eq(block.blockedId, blockedId)));
      return rows.length > 0;
    },
    async block(tx: Transaction, userId: string, blockedId: string): Promise<void> {
      await tx.insert(block).values({ userId, blockedId }).onConflictDoNothing();
    },
    async unblock(userId: string, blockedId: string): Promise<void> {
      await db.delete(block).where(and(eq(block.userId, userId), eq(block.blockedId, blockedId)));
    },
  };
}

export type FriendRepository = ReturnType<typeof createFriendRepository>;
