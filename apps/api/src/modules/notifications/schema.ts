import { notificationKinds } from "@budlearn/contracts";
import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { ownerId } from "../../infra/db/owner.ts";
import { user } from "../auth/schema.ts";

export const notification = pgTable(
  "notification",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: ownerId(),
    kind: text("kind", { enum: notificationKinds }).notNull(),
    /** The student who caused it, if it was someone else. */
    actorId: text("actor_id").references(() => user.id, { onDelete: "cascade" }),
    /** The quiz, deck or document it is about. Deleting that removes this too, which its feature takes care of. */
    targetId: uuid("target_id"),
    detail: text("detail").notNull().default(""),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("notification_user_created_idx").on(table.userId, table.createdAt),
    index("notification_actor_idx").on(table.actorId),
  ],
);
