import { and, desc, eq, lte } from "drizzle-orm";
import type { Database, Transaction } from "../../infra/db/client.ts";
import { groupGoal, groupGoalReward } from "../../infra/db/schema.ts";

export function createGoalRepository(db: Database) {
  return {
    /** What the group aimed for in a week: the last thing that was decided by then. */
    async target(groupId: string, week: string): Promise<number | null> {
      const [row] = await db
        .select({ target: groupGoal.target })
        .from(groupGoal)
        .where(and(eq(groupGoal.groupId, groupId), lte(groupGoal.week, week)))
        .orderBy(desc(groupGoal.week))
        .limit(1);
      return row?.target ?? null;
    },

    async setTarget(groupId: string, week: string, target: number | null): Promise<void> {
      await db.insert(groupGoal).values({ groupId, week, target }).onConflictDoUpdate({ target: [groupGoal.groupId, groupGoal.week], set: { target } });
    },

    async wasRewarded(userId: string, week: string): Promise<boolean> {
      return (await db.select().from(groupGoalReward).where(and(eq(groupGoalReward.userId, userId), eq(groupGoalReward.week, week)))).length > 0;
    },

    /** False when they had it already. */
    async claim(tx: Transaction, userId: string, week: string): Promise<boolean> {
      const rows = await tx.insert(groupGoalReward).values({ userId, week }).onConflictDoNothing().returning({ week: groupGoalReward.week });
      return rows.length > 0;
    },
  };
}

export type GoalRepository = ReturnType<typeof createGoalRepository>;
