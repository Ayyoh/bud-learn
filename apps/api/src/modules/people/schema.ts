import { boolean, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { ownerId } from "../../infra/db/owner.ts";

/** Only for students who chose one. Everyone else can't be found by others. */
export const username = pgTable("username", {
  userId: ownerId().primaryKey(),
  /** In small letters, so two can't differ only in capitals. */
  username: text("username").notNull().unique(),
  /** Whether they show up among random people and in searches. */
  listed: boolean("listed").notNull().default(true),
  /** Whether friends see when they are online. */
  showOnline: boolean("show_online").notNull().default(true),
  /** The last sign that they had BudLearn in view. Not kept for those who don't show it. */
  onlineAt: timestamp("online_at", { withTimezone: true }),
});
