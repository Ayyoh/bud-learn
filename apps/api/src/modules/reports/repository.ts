import { and, count, desc, eq, gt, isNotNull, isNull } from "drizzle-orm";
import type { Database, Transaction } from "../../infra/db/client.ts";
import { moderator, report, user } from "../../infra/db/schema.ts";

export function createReportRepository(db: Database) {
  return {
    async isModerator(userId: string): Promise<boolean> {
      return (await db.select().from(moderator).where(eq(moderator.userId, userId))).length > 0;
    },

    /** Lets the account with this email read the reports. False when there is none. */
    async appoint(email: string): Promise<boolean> {
      const [found] = await db.select({ userId: user.id }).from(user).where(eq(user.email, email));
      if (found) await db.insert(moderator).values(found).onConflictDoNothing();
      return found !== undefined;
    },

    async countOpen(): Promise<number> {
      return (await db.select({ count: count() }).from(report).where(isNull(report.doneAt)))[0]?.count ?? 0;
    },

    /** Newest first. */
    list: (done: boolean, limit: number) =>
      db
        .select()
        .from(report)
        .where(done ? isNotNull(report.doneAt) : isNull(report.doneAt))
        .orderBy(desc(report.createdAt))
        .limit(limit),

    async sentSince(tx: Transaction, userId: string, since: Date): Promise<number> {
      const [row] = await tx
        .select({ count: count() })
        .from(report)
        .where(and(eq(report.userId, userId), gt(report.createdAt, since)));
      return row?.count ?? 0;
    },

    async add(tx: Transaction, row: typeof report.$inferInsert): Promise<void> {
      await tx.insert(report).values(row);
    },

    async setDone(id: string, done: boolean): Promise<boolean> {
      const rows = await db
        .update(report)
        .set({ doneAt: done ? new Date() : null })
        .where(eq(report.id, id))
        .returning({ id: report.id });
      return rows.length > 0;
    },
  };
}

export type ReportRepository = ReturnType<typeof createReportRepository>;
