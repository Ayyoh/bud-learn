import { addDays, COINS, GROUP_GOAL_MIN_XP, type GoalWeek, type GroupGoal, mondayOf, type SetGroupGoal } from "@budlearn/contracts";
import { dayIn } from "../../core/days.ts";
import { AppError } from "../../core/errors.ts";
import type { Database } from "../../infra/db/client.ts";
import type { GroupService } from "../groups/index.ts";
import type { RewardService } from "../rewards/index.ts";
import type { ShowcaseService } from "../showcase/index.ts";
import type { GoalRepository } from "./repository.ts";

interface GoalDependencies {
  db: Pick<Database, "transaction">;
  goals: GoalRepository;
  groups: GroupService;
  rewards: RewardService;
  showcases: ShowcaseService;
}

export function createGoalService({ db, goals, groups, rewards, showcases }: GoalDependencies) {
  const thisMonday = (timeZone: string, now: Date) => mondayOf(dayIn(timeZone)(now));

  /** How a group did in a week. Null when it had no goal. */
  async function weekOf(userId: string, groupId: string, week: string): Promise<GoalWeek | null> {
    const target = await goals.target(groupId, week);
    if (target === null) return null;
    // The sum would give away what someone earned who shows it to nobody.
    const counted = await showcases.showsXp((await groups.members(groupId)).map(({ personId }) => personId));
    const [earned, collected] = await Promise.all([
      rewards.earnedBetween(counted, week, addDays(week, 6)),
      goals.wasRewarded(userId, week),
    ]);
    const xp = [...earned.values()].reduce((sum, one) => sum + one, 0);
    const mine = counted.includes(userId) ? (earned.get(userId) ?? 0) : null;
    return { week, target, xp, mine, canCollect: !collected && xp >= target && (mine ?? 0) >= GROUP_GOAL_MIN_XP, collected };
  }

  return {
    async open(userId: string, groupId: string, timeZone: string, now = new Date()): Promise<GroupGoal> {
      await groups.membership(userId, groupId);
      const monday = thisMonday(timeZone, now);
      const [thisWeek, lastWeek] = await Promise.all([weekOf(userId, groupId, monday), weekOf(userId, groupId, addDays(monday, -7))]);
      return { thisWeek, lastWeek: lastWeek?.canCollect ? lastWeek : null };
    },

    /** From this week on. What earlier weeks aimed for stays. */
    async set(userId: string, groupId: string, { target, timeZone }: SetGroupGoal, now = new Date()): Promise<void> {
      await groups.membership(userId, groupId);
      if (!(await groups.looksAfter(userId, groupId))) throw new AppError("conflict", "Only whoever looks after the group can set its goal.");
      await goals.setTarget(groupId, thisMonday(timeZone, now), target);
    },

    /** Gives the student their coins, for this week or the one before. They come once a week, however many groups someone is in. */
    async collect(userId: string, groupId: string, week: string, timeZone: string, now = new Date()): Promise<void> {
      await groups.membership(userId, groupId);
      const monday = thisMonday(timeZone, now);
      const found = week === monday || week === addDays(monday, -7) ? await weekOf(userId, groupId, week) : null;
      if (!found?.canCollect) throw new AppError("conflict", "There are no coins to collect for this week.");
      await db.transaction(async (tx) => {
        if (await goals.claim(tx, userId, week)) await rewards.give(tx, userId, COINS.groupGoal);
      });
    },
  };
}

export type GoalService = ReturnType<typeof createGoalService>;
