import { reportReasons } from "@budlearn/contracts";
import { boolean, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { ownerId } from "../../infra/db/owner.ts";
import { user } from "../auth/schema.ts";

/** Who reads the reports. Only added with `pnpm moderator`, never through the website. */
export const moderator = pgTable("moderator", { userId: ownerId().primaryKey() });

export const report = pgTable(
  "report",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Who sent it. */
    userId: ownerId(),
    aboutId: text("about_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    reason: text("reason", { enum: reportReasons }).notNull(),
    note: text("note").notNull().default(""),
    /** What the message said then. It stays when the message is deleted. */
    message: text("message"),
    /** Whether a copy of its picture was kept, by the id of the report. */
    hasPicture: boolean("has_picture").notNull().default(false),
    doneAt: timestamp("done_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("report_user_created_idx").on(table.userId, table.createdAt),
    index("report_about_idx").on(table.aboutId),
    index("report_created_idx").on(table.createdAt),
  ],
);
