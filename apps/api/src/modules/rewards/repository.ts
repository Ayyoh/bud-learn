import { type AchievementKey, DAILY_GOAL_XP } from "@budlearn/contracts";
import { and, asc, eq, gte, ne, sql } from "drizzle-orm";
import type { Database, Transaction } from "../../infra/db/client.ts";
import { rewardClaim, studyDay, unlockedAchievement, wallet } from "../../infra/db/schema.ts";

type Counter = "quizzes" | "goodQuizzes" | "perfectQuizzes" | "rightAnswers" | "cards" | "tasks";
export type Tally = Record<Counter | "xp", number>;

/** Something that can be rewarded. */
export interface Earned {
  kind: (typeof rewardClaim.$inferSelect)["kind"];
  id: string;
  xp: number;
  counts: Counter | null;
}

export const emptyTally = (): Tally => ({
  xp: 0,
  quizzes: 0,
  goodQuizzes: 0,
  perfectQuizzes: 0,
  rightAnswers: 0,
  cards: 0,
  tasks: 0,
});

type Reader = Pick<Transaction, "select">;

const totalOf = (column: (typeof studyDay)[keyof Tally]) => sql<number>`coalesce(sum(${column}), 0)::int`;
const tallyColumns = {
  xp: studyDay.xp,
  quizzes: studyDay.quizzes,
  goodQuizzes: studyDay.goodQuizzes,
  perfectQuizzes: studyDay.perfectQuizzes,
  rightAnswers: studyDay.rightAnswers,
  cards: studyDay.cards,
  tasks: studyDay.tasks,
};

export function createRewardRepository(db: Database) {
  return {
    async day(userId: string, date: string, from: Reader = db): Promise<Tally> {
      const [row] = await from
        .select(tallyColumns)
        .from(studyDay)
        .where(and(eq(studyDay.userId, userId), eq(studyDay.date, date)));
      return row ?? emptyTally();
    },

    async totals(userId: string, from: Reader = db): Promise<Tally> {
      const [row] = await from
        .select({
          xp: totalOf(studyDay.xp),
          quizzes: totalOf(studyDay.quizzes),
          goodQuizzes: totalOf(studyDay.goodQuizzes),
          perfectQuizzes: totalOf(studyDay.perfectQuizzes),
          rightAnswers: totalOf(studyDay.rightAnswers),
          cards: totalOf(studyDay.cards),
          tasks: totalOf(studyDay.tasks),
        })
        .from(studyDay)
        .where(eq(studyDay.userId, userId));
      return row ?? emptyTally();
    },

    /** Every day the student reached the daily goal, oldest first. */
    async goalDays(userId: string, from: Reader = db): Promise<string[]> {
      const rows = await from
        .select({ date: studyDay.date })
        .from(studyDay)
        .where(and(eq(studyDay.userId, userId), gte(studyDay.xp, DAILY_GOAL_XP)))
        .orderBy(asc(studyDay.date));
      return rows.map(({ date }) => date);
    },

    async coins(userId: string): Promise<number> {
      const [row] = await db.select({ coins: wallet.coins }).from(wallet).where(eq(wallet.userId, userId));
      return row?.coins ?? 0;
    },

    unlocked: (userId: string) =>
      db
        .select({ key: unlockedAchievement.key, unlockedAt: unlockedAchievement.unlockedAt })
        .from(unlockedAchievement)
        .where(eq(unlockedAchievement.userId, userId)),

    /** Returns those not rewarded before on this day or, for planner steps, ever. */
    async claim(tx: Transaction, userId: string, date: string, earned: Earned[]): Promise<Earned[]> {
      const rows = await tx
        .insert(rewardClaim)
        .values(earned.map(({ kind, id }) => ({ userId, kind, itemId: id, date })))
        .onConflictDoUpdate({
          target: [rewardClaim.userId, rewardClaim.kind, rewardClaim.itemId],
          set: { date },
          setWhere: and(sql`${rewardClaim.date} < excluded.date`, ne(rewardClaim.kind, "task")),
        })
        .returning({ kind: rewardClaim.kind, id: rewardClaim.itemId });
      const claimed = new Set(rows.map(({ kind, id }) => `${kind} ${id}`));
      return earned.filter(({ kind, id }) => claimed.has(`${kind} ${id}`));
    },

    async saveDay(tx: Transaction, userId: string, date: string, tally: Tally): Promise<void> {
      await tx
        .insert(studyDay)
        .values({ userId, date, ...tally })
        .onConflictDoUpdate({ target: [studyDay.userId, studyDay.date], set: tally });
    },

    /** Returns those that weren't unlocked yet. */
    async unlock(tx: Transaction, userId: string, keys: AchievementKey[]): Promise<AchievementKey[]> {
      if (keys.length === 0) return [];
      const rows = await tx
        .insert(unlockedAchievement)
        .values(keys.map((key) => ({ userId, key })))
        .onConflictDoNothing()
        .returning({ key: unlockedAchievement.key });
      return rows.map(({ key }) => key);
    },

    async addCoins(tx: Transaction, userId: string, coins: number): Promise<void> {
      await tx
        .insert(wallet)
        .values({ userId, coins })
        .onConflictDoUpdate({ target: wallet.userId, set: { coins: sql`${wallet.coins} + ${coins}` } });
    },
  };
}

export type RewardRepository = ReturnType<typeof createRewardRepository>;
