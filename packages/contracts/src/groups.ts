import { z } from "zod";
import { personSchema, usernameSchema } from "./friends.ts";
import { idSchema } from "./ids.ts";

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
