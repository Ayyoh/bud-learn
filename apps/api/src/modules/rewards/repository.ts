import { randomUUID } from "node:crypto";
import { type AchievementKey, DAILY_GOAL_XP } from "@budlearn/contracts";
import { and, asc, between, eq, gt, gte, inArray, isNull, ne, or, sql } from "drizzle-orm";
import type { Database, Transaction } from "../../infra/db/client.ts";
import { boost, ownedItem, rewardClaim, streakFreeze, studyDay, unlockedAchievement, wallet } from "../../infra/db/schema.ts";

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

    /** Days since then on which something was earned, oldest first. */
    earnedDays: (userId: string, since: string) =>
      db
        .select({ date: studyDay.date, xp: studyDay.xp })
        .from(studyDay)
        .where(and(eq(studyDay.userId, userId), gte(studyDay.date, since), gt(studyDay.xp, 0)))
        .orderBy(asc(studyDay.date)),

    /** The XP each of these students earned from one day to another, both included. Those without any are left out. */
    async earnedBetween(userIds: string[], start: string, end: string): Promise<Map<string, number>> {
      const rows = await db
        .select({ userId: studyDay.userId, xp: totalOf(studyDay.xp) })
        .from(studyDay)
        .where(and(inArray(studyDay.userId, userIds), between(studyDay.date, start, end)))
        .groupBy(studyDay.userId);
      return new Map(rows.map(({ userId, xp }) => [userId, xp]));
    },

    /** Used and unused, in the order they were bought. */
    freezes: (userId: string, from: Reader = db) =>
      from
        .select({ id: streakFreeze.id, boughtOn: streakFreeze.boughtOn, usedOn: streakFreeze.usedOn })
        .from(streakFreeze)
        .where(eq(streakFreeze.userId, userId))
        .orderBy(asc(streakFreeze.boughtOn), asc(streakFreeze.id)),

    async addFreeze(tx: Transaction, userId: string, id: string, boughtOn: string): Promise<void> {
      await tx.insert(streakFreeze).values({ id, userId, boughtOn });
    },

    async useFreeze(tx: Transaction, id: string, usedOn: string): Promise<void> {
      await tx.update(streakFreeze).set({ usedOn }).where(eq(streakFreeze.id, id));
    },

    /** Covers days that were missed already. */
    async repair(tx: Transaction, userId: string, id: string, days: string[]): Promise<void> {
      const rows = days.map((day, index) => ({ id: index === 0 ? id : randomUUID(), userId, boughtOn: day, usedOn: day }));
      await tx.insert(streakFreeze).values(rows);
    },

    /** Those that count at this moment. */
    async boosts(userId: string, today: string, now: Date, from: Reader = db): Promise<{ xpUntil: Date | null; quests: boolean }> {
      const rows = await from
        .select({ kind: boost.kind, endsAt: boost.endsAt })
        .from(boost)
        .where(and(eq(boost.userId, userId), or(gt(boost.endsAt, now), and(isNull(boost.endsAt), eq(boost.date, today)))));
      return {
        xpUntil: rows.find(({ kind }) => kind === "xp_boost")?.endsAt ?? null,
        quests: rows.some(({ kind }) => kind === "quest_boost"),
      };
    },

    /** Whether this id was used to buy something. */
    async isBought(tx: Transaction, userId: string, id: string): Promise<boolean> {
      const freezes = await tx.select({ id: streakFreeze.id }).from(streakFreeze).where(and(eq(streakFreeze.id, id), eq(streakFreeze.userId, userId)));
      const boosts = await tx.select({ id: boost.id }).from(boost).where(and(eq(boost.id, id), eq(boost.userId, userId)));
      return freezes.length + boosts.length > 0;
    },

    async addBoost(tx: Transaction, values: typeof boost.$inferInsert): Promise<void> {
      await tx.insert(boost).values(values);
    },

    async coins(userId: string, from: Reader = db): Promise<number> {
      const [row] = await from.select({ coins: wallet.coins }).from(wallet).where(eq(wallet.userId, userId));
      return row?.coins ?? 0;
    },

    /** All coins ever earned, spent or not. */
    async coinsEarned(userId: string, from: Reader = db): Promise<number> {
      const [row] = await from.select({ earned: wallet.earned }).from(wallet).where(eq(wallet.userId, userId));
      return row?.earned ?? 0;
    },

    /** What the student bought to wear. */
    async items(userId: string, from: Reader = db): Promise<Set<string>> {
      const rows = await from.select({ item: ownedItem.item }).from(ownedItem).where(eq(ownedItem.userId, userId));
      return new Set(rows.map(({ item }) => item));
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
        .values({ userId, coins, earned: coins })
        .onConflictDoUpdate({
          target: wallet.userId,
          set: { coins: sql`${wallet.coins} + ${coins}`, earned: sql`${wallet.earned} + ${coins}` },
        });
    },

    async takeCoins(tx: Transaction, userId: string, coins: number): Promise<void> {
      await tx.update(wallet).set({ coins: sql`${wallet.coins} - ${coins}` }).where(eq(wallet.userId, userId));
    },
  };
}

export type RewardRepository = ReturnType<typeof createRewardRepository>;
