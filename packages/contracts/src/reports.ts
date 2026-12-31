import { z } from "zod";
import { personSchema, usernameSchema } from "./friends.ts";
import { idSchema } from "./ids.ts";

// Students telling moderators about someone who misbehaves.

export const REPORT_NOTE_MAX = 500;
export const REPORTS_PER_DAY = 10;

export const reportReasons = ["bullying", "spam", "inappropriate", "impersonation", "other"] as const;
export type ReportReason = (typeof reportReasons)[number];

export const sendReportSchema = z.object({
  /** Who it is about. */
  username: usernameSchema,
  /** The message it is about, which they must have sent. */
  messageId: idSchema.nullable(),
  reason: z.enum(reportReasons),
  note: z.string().trim().max(REPORT_NOTE_MAX, `Use ${REPORT_NOTE_MAX} characters or fewer.`),
});
export type SendReport = z.infer<typeof sendReportSchema>;

export const reportAccessSchema = z.object({
  isModerator: z.boolean(),
  /** How many reports wait. Zero for everyone else. */
  open: z.number().int(),
});

export const reportSchema = z.object({
  id: idSchema,
  about: personSchema,
  from: personSchema,
  reason: z.enum(reportReasons),
  note: z.string(),
  /** What the message said when it was reported, also if it was deleted later. Null when it is about the person. */
  message: z.string().nullable(),
  /** Whether the message was a picture, which moderators can open. */
  picture: z.boolean(),
  done: z.boolean(),
  createdAt: z.iso.datetime(),
});
export type Report = z.infer<typeof reportSchema>;
export const reportListSchema = z.array(reportSchema);
export const closeReportSchema = z.object({ done: z.boolean() });
