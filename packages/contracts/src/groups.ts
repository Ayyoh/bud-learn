import { z } from "zod";
import { personSchema, usernameSchema } from "./friends.ts";
import { idSchema } from "./ids.ts";
import { daySchema, timeZoneSchema } from "./progress.ts";

// Study groups: friends who share one chat, their quizzes and decks, and a ranking.

export const GROUP_NAME_MAX = 50;
/** With the student who made it. */
export const GROUP_MEMBERS_MAX = 20;
/** How many groups one student can be in. */
export const GROUPS_MAX = 30;

export const groupNameSchema = z.object({
  name: z.string().trim().min(1, "Give the group a name.").max(GROUP_NAME_MAX, `Use ${GROUP_NAME_MAX} characters or fewer.`),
});
/** Friends to add, by username. */
export const groupMembersSchema = z.object({
  usernames: z.array(usernameSchema).min(1, "Choose at least one friend.").max(GROUP_MEMBERS_MAX - 1, `A group holds ${GROUP_MEMBERS_MAX} people.`),
});
export const createGroupSchema = groupNameSchema.extend(groupMembersSchema.shape);
export type CreateGroup = z.infer<typeof createGroupSchema>;

export const groupRefSchema = z.object({ id: idSchema, name: z.string() });
export type GroupRef = z.infer<typeof groupRefSchema>;

export const groupSchema = groupRefSchema.extend({
  /** Whether the student looks after it: they can rename it and remove others. That is whoever has been in it longest. */
  isOwner: z.boolean(),
  /** Longest in it first. People the student has a block with are left out. */
  members: z.array(personSchema.extend({ isMe: z.boolean(), isOwner: z.boolean() })),
});
export type Group = z.infer<typeof groupSchema>;

/** How much XP a group can aim for together, every week. */
export const groupGoals = [500, 1000, 2000, 3500, 5000, 10_000] as const;
export const setGroupGoalSchema = z.object({
  target: z.literal(groupGoals).nullable(),
  timeZone: timeZoneSchema,
});
export type SetGroupGoal = z.infer<typeof setGroupGoalSchema>;
export const collectGoalSchema = z.object({ week: daySchema, timeZone: timeZoneSchema });

export const goalWeekSchema = z.object({
  /** Its Monday. */
  week: daySchema,
  target: z.number().int(),
  /** What the members earned together. Those who keep their XP or activity to themselves aren't counted. */
  xp: z.number().int(),
  /** The student's own part of it. Null when it isn't counted. */
  mine: z.number().int().nullable(),
  /** Whether coins wait for the student. */
  canCollect: z.boolean(),
  /** Whether they had their coins for a group goal this week, from this group or another one. */
  collected: z.boolean(),
});
export type GoalWeek = z.infer<typeof goalWeekSchema>;
export const groupGoalSchema = z.object({
  /** Null when the group has no goal. */
  thisWeek: goalWeekSchema.nullable(),
  /** Only while coins still wait. */
  lastWeek: goalWeekSchema.nullable(),
});
export type GroupGoal = z.infer<typeof groupGoalSchema>;
