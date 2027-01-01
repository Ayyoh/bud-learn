import {
  type Achievement,
  achievements,
  addDays,
  BOOST,
  type BuyPowerUp,
  COINS,
  DAILY_XP_LIMIT,
  levelOf,
  MAX_FREEZES,
  POWER_UP_PRICES,
  type PowerUp,
  REWARDED_TASKS_A_DAY,
  type Rewards,
  type ShopItem,
  shopItems,
  XP_BOOST_MINUTES,
} from "@budlearn/contracts";
import { dayIn } from "../../core/days.ts";
import { AppError } from "../../core/errors.ts";
import type { Database, Transaction } from "../../infra/db/client.ts";
import { lockStudent } from "../../infra/db/locks.ts";
import type { NotificationService } from "../notifications/index.ts";
import { questsFor } from "./quests.ts";
import type { Earned, RewardRepository, Tally } from "./repository.ts";
import { bestStreakOf, coverMissedDays, lostStreakOf, streakOf } from "./streak.ts";

const WEEK = 7;

const usedDays = (freezes: { usedOn: string | null }[]) => freezes.flatMap(({ usedOn }) => usedOn ?? []);

export function createRewardService(db: Pick<Database, "transaction">, rewards: RewardRepository, notifications: NotificationService) {
  /** How far a student is with everything achievements count. */
  async function reached(userId: string, from?: Transaction): Promise<Record<Achievement["metric"], number>> {
    const totals = await rewards.totals(userId, from);
    const goalDays = await rewards.goalDays(userId, from);
    const freezes = await rewards.freezes(userId, from);
    const items = await rewards.items(userId, from);
    const owned = (part?: ShopItem["part"]) => shopItems.filter((item) => items.has(item.key) && (!part || item.part === part)).length;
    return {
      ...totals,
      level: levelOf(totals.xp).level,
      streak: bestStreakOf(goalDays, usedDays(freezes)),
      coins: await rewards.coinsEarned(userId, from),
      items: owned(),
      outfits: owned("outfit"),
      borders: owned("border"),
      banners: owned("banner"),
    };
  }

  /**
   * Unlocks achievements the student has reached, and pays for them. Must run under the student's lock, after whatever may
   * have reached them is saved.
   */
  async function unlockReached(tx: Transaction, userId: string): Promise<void> {
    const have = await reached(userId, tx);
    for (;;) {
      const keys = achievements.filter(({ metric, target }) => have[metric] >= target).map(({ key }) => key);
      const unlocked = await rewards.unlock(tx, userId, keys);
      if (unlocked.length === 0) return;
      for (const key of unlocked) await notifications.reached(tx, userId, "achievement", key);
      const coins = unlocked.length * COINS.achievement;
      await rewards.addCoins(tx, userId, coins);
      // Those coins may be just what the next one needs.
      have.coins += coins;
    }
  }

  /** Uses freezes for days missed since the last visit. Must run under the student's lock, and before anything counts today. */
  async function useFreezes(tx: Transaction, userId: string, today: string): Promise<void> {
    const freezes = await rewards.freezes(userId, tx);
    if (freezes.every(({ usedOn }) => usedOn !== null)) return;
    for (const { id, usedOn } of coverMissedDays(await rewards.goalDays(userId, tx), freezes, today)) {
      await rewards.useFreeze(tx, id, usedOn);
    }
  }

  /** Where a student stands, without changing anything. */
  async function read(userId: string, today: string, now: Date): Promise<Rewards> {
    const [day, have, goalDays, held, coins, unlocked, boosts] = await Promise.all([
      rewards.day(userId, today),
      reached(userId),
      rewards.goalDays(userId),
      rewards.freezes(userId),
      rewards.coins(userId),
      rewards.unlocked(userId),
      rewards.boosts(userId, today, now),
    ]);
    // Freezes that will be used on the next visit already count.
    const covered = new Map(coverMissedDays(goalDays, held, today).map(({ id, usedOn }) => [id, usedOn]));
    const freezes = held.map((freeze) => ({ ...freeze, usedOn: covered.get(freeze.id) ?? freeze.usedOn }));
    const frozenDays = usedDays(freezes);
    const streak = streakOf(goalDays, frozenDays, today);
    const [reachedDays, frozen] = [new Set(goalDays), new Set(frozenDays)];
    const unlockedAt = new Map(unlocked.map((row) => [row.key, row.unlockedAt.toISOString()]));
    return {
      xp: have.xp,
      coins,
      todayXp: day.xp,
      streak: {
        ...streak,
        week: Array.from({ length: WEEK }, (_, index) => {
          const date = addDays(today, index - WEEK + 1);
          return { date, done: reachedDays.has(date), frozen: frozen.has(date) };
        }),
        freezes: freezes.filter(({ usedOn }) => usedOn === null).length,
        lost: lostStreakOf(goalDays, frozenDays, today)?.days ?? 0,
      },
      boosts: { xpUntil: boosts.xpUntil?.toISOString() ?? null, quests: boosts.quests },
      quests: questsFor(userId, today).map(({ metric, target }) => ({
        metric,
        target,
        progress: Math.min(target, day[metric]),
      })),
      achievements: achievements.map(({ key, metric, target }) => ({
        key,
        progress: Math.min(target, have[metric]),
        unlockedAt: unlockedAt.get(key) ?? null,
      })),
    };
  }

  /** Takes coins inside the transaction that hands over what they buy. */
  async function spend(tx: Transaction, userId: string, price: number): Promise<void> {
    await lockStudent(tx, userId, "rewards");
    const missing = price - (await rewards.coins(userId, tx));
    if (missing > 0) throw new AppError("conflict", `You need ${missing} more ${missing === 1 ? "coin" : "coins"}.`);
    await rewards.takeCoins(tx, userId, price);
  }

  type Prepare = (tx: Transaction, userId: string, id: string, today: string, now: Date) => Promise<() => Promise<void>>;
  /** Checks that each power-up is of use now, and gives what hands it over once it is paid for. */
  const prepare: Record<PowerUp, Prepare> = {
    async freeze(tx, userId, id, today) {
      const unused = (await rewards.freezes(userId, tx)).filter(({ usedOn }) => usedOn === null);
      if (unused.length >= MAX_FREEZES) throw new AppError("conflict", `You can hold ${MAX_FREEZES} freezes at a time.`);
      return () => rewards.addFreeze(tx, userId, id, today);
    },
    async repair(tx, userId, id, today) {
      const lost = lostStreakOf(await rewards.goalDays(userId, tx), usedDays(await rewards.freezes(userId, tx)), today);
      if (!lost) throw new AppError("conflict", "There is no streak to repair.");
      return () => rewards.repair(tx, userId, id, lost.missed);
    },
    async xp_boost(tx, userId, id, today, now) {
      if ((await rewards.boosts(userId, today, now, tx)).xpUntil) throw new AppError("conflict", "Double XP is on already.");
      const { xp } = await rewards.day(userId, today, tx);
      if (xp >= DAILY_XP_LIMIT) throw new AppError("conflict", "You've earned all the XP a day can bring. Try again tomorrow.");
      const endsAt = new Date(now.getTime() + XP_BOOST_MINUTES * 60_000);
      return () => rewards.addBoost(tx, { id, userId, kind: "xp_boost", date: today, endsAt });
    },
    async quest_boost(tx, userId, id, today, now) {
      if ((await rewards.boosts(userId, today, now, tx)).quests) throw new AppError("conflict", "Double quest coins are on already.");
      const day = await rewards.day(userId, today, tx);
      if (questsFor(userId, today).every(({ metric, target }) => day[metric] >= target)) {
        throw new AppError("conflict", "You've finished today's quests. Try again tomorrow.");
      }
      return () => rewards.addBoost(tx, { id, userId, kind: "quest_boost", date: today });
    },
  };

  return {
    spend,
    unlockReached,

    /** Pays for a power-up and puts it to use. Refuses those that would do nothing, so no coins are wasted. */
    async buyPowerUp(userId: string, { id, powerUp, timeZone }: BuyPowerUp, now = new Date()): Promise<void> {
      const today = dayIn(timeZone)(now);
      await db.transaction(async (tx) => {
        await lockStudent(tx, userId, "rewards");
        if (await rewards.isBought(tx, userId, id)) return;
        await useFreezes(tx, userId, today);
        const handOver = await prepare[powerUp](tx, userId, id, today, now);
        await spend(tx, userId, POWER_UP_PRICES[powerUp]);
        await handOver();
      });
    },

    /** Hands over coins that something else decided on, inside its transaction. */
    async give(tx: Transaction, userId: string, coins: number): Promise<void> {
      await lockStudent(tx, userId, "rewards");
      await rewards.addCoins(tx, userId, coins);
      await unlockReached(tx, userId);
    },

    /** The achievements a student has. */
    unlocked: async (userId: string) => new Set((await rewards.unlocked(userId)).map(({ key }) => key)),

    /** How much was earned on each of the last days, leaving out those without anything. */
    earnedDays: (userId: string, since: string) => rewards.earnedDays(userId, since),
    earnedBetween: rewards.earnedBetween,

    /**
     * Rewards what a student just did. Call it last in the transaction that records the work, so there is never one
     * without the other. What was rewarded already is skipped.
     */
    async award(tx: Transaction, userId: string, timeZone: string, earned: Earned[], now = new Date()): Promise<void> {
      if (earned.length === 0) return;
      await lockStudent(tx, userId, "rewards");
      const today = dayIn(timeZone)(now);
      await useFreezes(tx, userId, today);
      const before = await rewards.day(userId, today, tx);
      const allowed = earned.filter(({ kind }) => kind !== "task" || before.tasks < REWARDED_TASKS_A_DAY);
      const fresh = allowed.length > 0 ? await rewards.claim(tx, userId, today, allowed) : [];
      if (fresh.length === 0) return;

      const boosts = await rewards.boosts(userId, today, now, tx);
      const after = { ...before };
      for (const { xp, counts } of fresh) {
        after.xp = Math.min(DAILY_XP_LIMIT, after.xp + xp * (boosts.xpUntil ? BOOST : 1));
        if (counts) after[counts] += 1;
      }
      await rewards.saveDay(tx, userId, today, after);

      const totals = await rewards.totals(userId, tx);
      const quests = questsFor(userId, today);
      const doneIn = (tally: Tally) => quests.filter(({ metric, target }) => tally[metric] >= target).length;
      const [questsBefore, questsDone] = [doneIn(before), doneIn(after)];
      const { level } = levelOf(totals.xp);
      const levelsGained = level - levelOf(totals.xp - (after.xp - before.xp)).level;
      const questCoins =
        (questsDone - questsBefore) * COINS.quest +
        (questsDone === quests.length && questsBefore < questsDone ? COINS.allQuests : 0);
      const coins = levelsGained * COINS.levelUp + questCoins * (boosts.quests ? BOOST : 1);
      if (coins > 0) await rewards.addCoins(tx, userId, coins);
      if (levelsGained > 0) await notifications.reached(tx, userId, "level_up", String(level));
      await unlockReached(tx, userId);
    },

    async find(userId: string, timeZone: string, now = new Date()): Promise<Rewards> {
      const today = dayIn(timeZone)(now);
      await db.transaction(async (tx) => {
        await lockStudent(tx, userId, "rewards");
        await useFreezes(tx, userId, today);
        // For achievements that are newer than what reached them.
        await unlockReached(tx, userId);
      });
      return read(userId, today, now);
    },

    /** For someone else's eyes. Another student's visit, maybe from another time zone, must not use up a freeze. */
    peek: (userId: string, timeZone: string, now = new Date()) => read(userId, dayIn(timeZone)(now), now),
  };
}

export type RewardService = ReturnType<typeof createRewardService>;
