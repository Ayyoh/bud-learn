import { z } from "zod";
import { personSchema } from "./friends.ts";
import { idSchema } from "./ids.ts";

export const notificationKinds = ["friend_request", "friend_accepted", "set_shared"] as const;
export type NotificationKind = (typeof notificationKinds)[number];

export const notificationSchema = z.object({
  id: idSchema,
  kind: z.enum(notificationKinds),
  /** Who caused it. */
  person: personSchema,
  /** The title of what was shared. Empty for the other kinds. */
  detail: z.string(),
  read: z.boolean(),
  createdAt: z.iso.datetime(),
});
export type Notification = z.infer<typeof notificationSchema>;
/** Newest first. */
export const notificationListSchema = z.array(notificationSchema);
