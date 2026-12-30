import {
  type Achievement,
  achievements,
  addDays,
  COINS,
  DAILY_XP_LIMIT,
  levelOf,
  REWARDED_TASKS_A_DAY,
  type Rewards,
} from "@budlearn/contracts";
import { dayIn } from "../../core/days.ts";
import type { Transaction } from "../../infra/db/client.ts";
import { lockStudent } from "../../infra/db/locks.ts";
import { questsFor } from "./quests.ts";
import type { Earned, RewardRepository, Tally } from "./repository.ts";
import { streakOf } from "./streak.ts";

const WEEK = 7;

export function createRewardService(rewards: RewardRepository) {
  /** How far a student is with what an achievement counts. */
  const reached = (metric: Achievement["metric"], totals: Tally, bestStreak: number) =>
    metric === "level" ? levelOf(totals.xp).level : metric === "streak" ? bestStreak : totals[metric];

  return {
    /**
     * Rewards what a student just did. Call it last in the transaction that records the work, so there is never one
     * without the other. What was rewarded already is skipped.
     */
    async award(tx: Transaction, userId: string, timeZone: string, earned: Earned[], now = new Date()): Promise<void> {
      if (earned.length === 0) return;
      await lockStudent(tx, userId, "rewards");
      const today = dayIn(timeZone)(now);
      const before = await rewards.day(userId, today, tx);
      const allowed = earned.filter(({ kind }) => kind !== "task" || before.tasks < REWARDED_TASKS_A_DAY);
      const fresh = allowed.length > 0 ? await rewards.claim(tx, userId, today, allowed) : [];
      if (fresh.length === 0) return;

      const after = { ...before };
      for (const { xp, counts } of fresh) {
        after.xp = Math.min(DAILY_XP_LIMIT, after.xp + xp);
        if (counts) after[counts] += 1;
      }
      await rewards.saveDay(tx, userId, today, after);

      const [totals, goalDays] = [await rewards.totals(userId, tx), await rewards.goalDays(userId, tx)];
      const { best } = streakOf(goalDays, today);
      const unlocked = await rewards.unlock(
        tx,
        userId,
        achievements.filter(({ metric, target }) => reached(metric, totals, best) >= target).map(({ key }) => key),
      );
      const quests = questsFor(userId, today);
      const doneIn = (tally: Tally) => quests.filter(({ metric, target }) => tally[metric] >= target).length;
      const [questsBefore, questsDone] = [doneIn(before), doneIn(after)];
      const levelsGained = levelOf(totals.xp).level - levelOf(totals.xp - (after.xp - before.xp)).level;
      const coins =
        levelsGained * COINS.levelUp +
        unlocked.length * COINS.achievement +
        (questsDone - questsBefore) * COINS.quest +
        (questsDone === quests.length && questsBefore < questsDone ? COINS.allQuests : 0);
      if (coins > 0) await rewards.addCoins(tx, userId, coins);
    },

    async find(userId: string, timeZone: string, now = new Date()): Promise<Rewards> {
      const today = dayIn(timeZone)(now);
      const [day, totals, goalDays, coins, unlocked] = await Promise.all([
        rewards.day(userId, today),
        rewards.totals(userId),
        rewards.goalDays(userId),
        rewards.coins(userId),
        rewards.unlocked(userId),
      ]);
      const streak = streakOf(goalDays, today);
      const reachedDays = new Set(goalDays);
      const unlockedAt = new Map(unlocked.map((row) => [row.key, row.unlockedAt.toISOString()]));
      return {
        xp: totals.xp,
        coins,
        todayXp: day.xp,
        streak: {
          ...streak,
          week: Array.from({ length: WEEK }, (_, index) => {
            const date = addDays(today, index - WEEK + 1);
            return { date, done: reachedDays.has(date) };
          }),
        },
        quests: questsFor(userId, today).map(({ metric, target }) => ({
          metric,
          target,
          progress: Math.min(target, day[metric]),
        })),
        achievements: achievements.map(({ key, metric, target }) => ({
          key,
          progress: Math.min(target, reached(metric, totals, streak.best)),
          unlockedAt: unlockedAt.get(key) ?? null,
        })),
      };
    },
  };
}

export type RewardService = ReturnType<typeof createRewardService>;
