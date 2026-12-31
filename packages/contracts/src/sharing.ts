import { z } from "zod";
import { personSchema, usernameSchema } from "./friends.ts";
import { idSchema } from "./ids.ts";
import { achievementKeySchema } from "./rewards.ts";

// What students share with friends and groups. Whoever gets a quiz or deck can add a copy of their own.

export const setKindSchema = z.enum(["quiz", "deck"]);
export type SetKind = z.infer<typeof setKindSchema>;

/** What can be shared in a chat, by the id of the student's own. */
export const shareItemSchema = z.discriminatedUnion("type", [
  z.object({ type: setKindSchema, id: idSchema }),
  /** A finished quiz with what the student got, as a challenge to do better. */
  z.object({ type: z.literal("result"), attemptId: idSchema }),
  /** A quiz for a group to take together. Everyone sees the scores once they have finished it. */
  z.object({ type: z.literal("group_quiz"), id: idSchema }),
  /** An answer of the tutor. */
  z.object({ type: z.literal("answer"), messageId: idSchema }),
  z.object({ type: z.literal("achievement"), key: achievementKeySchema }),
]);
export type ShareItem = z.infer<typeof shareItemSchema>;

/** A friend or a group. */
export const chatTargetSchema = z.union([z.object({ username: usernameSchema }), z.object({ groupId: idSchema })]);
export type ChatTarget = z.infer<typeof chatTargetSchema>;

export const shareSchema = z.object({ to: chatTargetSchema, item: shareItemSchema });
export type Share = z.infer<typeof shareSchema>;

export const sharedSetSchema = z.object({
  id: idSchema,
  kind: setKindSchema,
  title: z.string(),
  /** How many questions or cards are in it. */
  size: z.number().int(),
  from: personSchema,
  sharedAt: z.iso.datetime(),
});
export type SharedSet = z.infer<typeof sharedSetSchema>;
export const sharedSetListSchema = z.array(sharedSetSchema);
export const addedSetSchema = z.object({ kind: setKindSchema, id: idSchema });
