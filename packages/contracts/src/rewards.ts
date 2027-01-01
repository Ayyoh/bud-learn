import { z } from "zod";
import { banners, borders, outfits, shopItems } from "./shop.ts";
import { daySchema } from "./progress.ts";

// The rules for rewards. The server applies them; clients use them to explain what earns what.

export const XP = { rightAnswer: 10, partialAnswer: 5, card: 2, task: 10 } as const;
/** Enough to count as a day of studying, which keeps the streak going. */
export const DAILY_GOAL_XP = 20;
export const DAILY_XP_LIMIT = 300;
/** What a student has to add to a group's goal to share in its coins. */
export const GROUP_GOAL_MIN_XP = 50;
/** Students tick off steps themselves, so only so many count. */
export const REWARDED_TASKS_A_DAY = 3;
export const COINS = { quest: 10, allQuests: 10, levelUp: 50, achievement: 25, groupGoal: 50 } as const;
/** Shorter quizzes are too easy to ace to count as a high or perfect score. */
export const SCORE_MIN_QUESTIONS = 5;
export const GOOD_SCORE = 80;

/** Level 2 starts at 100 XP, and each level after it takes 100 more than the one before. */
const startOfLevel = (level: number) => 50 * level * (level - 1);

export function levelOf(xp: number) {
  const level = Math.floor((1 + Math.sqrt(1 + xp / 12.5)) / 2);
  const start = startOfLevel(level);
  return { level, earned: xp - start, needed: startOfLevel(level + 1) - start };
}

export const questMetrics = ["quizzes", "goodQuizzes", "rightAnswers", "cards", "tasks", "xp"] as const;

export const achievements = [
  { key: "first_quiz", title: "First steps", description: "Finish a quiz", metric: "quizzes", target: 1 },
  { key: "quizzes_25", title: "Quiz regular", description: "Finish 25 quizzes", metric: "quizzes", target: 25 },
  { key: "perfect_1", title: "Flawless", description: "Get 100% on a quiz of 5 or more questions", metric: "perfectQuizzes", target: 1 },
  { key: "perfect_10", title: "Perfectionist", description: "Get 100% on 10 quizzes of 5 or more questions", metric: "perfectQuizzes", target: 10 },
  { key: "answers_100", title: "Sharp mind", description: "Answer 100 questions right", metric: "rightAnswers", target: 100 },
  { key: "answers_500", title: "Know-it-all", description: "Answer 500 questions right", metric: "rightAnswers", target: 500 },
  { key: "cards_100", title: "Card collector", description: "Review 100 flashcards", metric: "cards", target: 100 },
  { key: "cards_1000", title: "Memory master", description: "Review 1,000 flashcards", metric: "cards", target: 1000 },
  { key: "tasks_10", title: "Good planner", description: "Finish 10 planner steps", metric: "tasks", target: 10 },
  { key: "streak_3", title: "Warming up", description: "Study 3 days in a row", metric: "streak", target: 3 },
  { key: "streak_7", title: "On fire", description: "Study 7 days in a row", metric: "streak", target: 7 },
  { key: "streak_30", title: "Unstoppable", description: "Study 30 days in a row", metric: "streak", target: 30 },
  { key: "streak_100", title: "Living legend", description: "Study 100 days in a row", metric: "streak", target: 100 },
  { key: "level_5", title: "Rising star", description: "Reach level 5", metric: "level", target: 5 },
  { key: "level_10", title: "Scholar", description: "Reach level 10", metric: "level", target: 10 },
  { key: "level_25", title: "Grandmaster", description: "Reach level 25", metric: "level", target: 25 },
  { key: "xp_2500", title: "XP hunter", description: "Earn 2,500 XP", metric: "xp", target: 2500 },
  { key: "xp_10000", title: "XP master", description: "Earn 10,000 XP", metric: "xp", target: 10_000 },
  { key: "xp_50000", title: "XP titan", description: "Earn 50,000 XP", metric: "xp", target: 50_000 },
  { key: "coins_1000", title: "Piggy bank", description: "Earn 1,000 coins in all", metric: "coins", target: 1000 },
  { key: "coins_10000", title: "Vault Breaker", description: "Earn 10,000 coins in all", metric: "coins", target: 10_000 },
  { key: "items_1", title: "Fresh look", description: "Buy something to wear in the shop", metric: "items", target: 1 },
  { key: "all_outfits", title: "Outfit collector", description: "Own every outfit for Bud", metric: "outfits", target: outfits.length },
  { key: "all_borders", title: "Border collector", description: "Own every avatar border", metric: "borders", target: borders.length },
  { key: "all_banners", title: "Banner collector", description: "Own every banner in the shop", metric: "banners", target: banners.length },
  { key: "all_items", title: "Sold out", description: "Own everything there is to wear", metric: "items", target: shopItems.length },
] as const;
export type Achievement = (typeof achievements)[number];
export type AchievementKey = Achievement["key"];
export const achievementKeySchema = z.enum(achievements.map(({ key }) => key) as AchievementKey[]);

const total = z.number().int();

export const rewardsSchema = z.object({
  /** Everything earned so far. Never goes down. */
  xp: total,
  /** What is left to spend. */
  coins: total,
  todayXp: total,
  streak: z.object({
    current: total,
    best: total,
    /** The last 7 days, ending today. */
    week: z.array(z.object({ date: daySchema, done: z.boolean(), frozen: z.boolean() })),
    /** Freezes ready to cover a missed day. */
    freezes: total,
    /** Days in the streak that was just lost and can still be repaired, or 0. */
    lost: total,
  }),
  boosts: z.object({
    /** XP counts double until then. */
    xpUntil: z.iso.datetime().nullable(),
    /** Today's quests bring double coins. */
    quests: z.boolean(),
  }),
  /** Today's, which change every day. */
  quests: z.array(z.object({ metric: z.enum(questMetrics), target: total, progress: total })),
  achievements: z.array(
    z.object({
      key: z.enum(achievements.map(({ key }) => key)),
      progress: total,
      unlockedAt: z.iso.datetime().nullable(),
    }),
  ),
});

export type QuestMetric = (typeof questMetrics)[number];
export type Rewards = z.infer<typeof rewardsSchema>;
export type Quest = Rewards["quests"][number];
