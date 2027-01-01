import { z } from "zod";
import { personSchema } from "./friends.ts";
import { idSchema } from "./ids.ts";

/** What another student did. */
export const personNewsKinds = ["friend_request", "friend_accepted", "set_shared", "challenge_missed", "group_added"] as const;
/** Something the AI was making that is done, or that couldn't be made. */
export const workNewsKinds = [
  "quiz_ready",
  "quiz_failed",
  "deck_ready",
  "deck_failed",
  "document_ready",
  "document_failed",
  "guide_ready",
  "guide_failed",
] as const;
/** What the student reached. */
export const milestoneKinds = ["level_up", "rank_up", "achievement"] as const;

export const notificationKinds = [...personNewsKinds, ...workNewsKinds, ...milestoneKinds] as const;
export type NotificationKind = (typeof notificationKinds)[number];

const base = { id: idSchema, read: z.boolean(), createdAt: z.iso.datetime() };

export const personNewsSchema = z.object({
  ...base,
  kind: z.enum(personNewsKinds),
  person: personSchema,
  /** The title of what was shared, the name of the group, or the key of the battle subject. Empty for the other kinds. */
  detail: z.string(),
});
export const workNewsSchema = z.object({
  ...base,
  kind: z.enum(workNewsKinds),
  /** The quiz, deck or document. A study guide is on its document's page. */
  targetId: idSchema,
  /** Its title. */
  detail: z.string(),
});
export const milestoneSchema = z.object({
  ...base,
  kind: z.enum(milestoneKinds),
  /** The level, the MMR that gave the new rank, or the key of the achievement. */
  detail: z.string(),
});
export const notificationSchema = z.discriminatedUnion("kind", [personNewsSchema, workNewsSchema, milestoneSchema]);

export type PersonNews = z.infer<typeof personNewsSchema>;
export type WorkNews = z.infer<typeof workNewsSchema>;
export type Milestone = z.infer<typeof milestoneSchema>;
export type Notification = z.infer<typeof notificationSchema>;
/** Newest first. */
export const notificationListSchema = z.array(notificationSchema);
