import { bigint, bigserial, boolean, index, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { ownerId } from "../../infra/db/owner.ts";

export const studyGroup = pgTable("study_group", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const studyGroupMember = pgTable(
  "study_group_member",
  {
    groupId: uuid("group_id")
      .notNull()
      .references(() => studyGroup.id, { onDelete: "cascade" }),
    userId: ownerId(),
    /** The order they joined in. Whoever has been in it longest looks after the group. */
    position: bigserial("position", { mode: "number" }).notNull(),
    /** Positions of messages: they see those after the first, and have read them up to the second. */
    fromPosition: bigint("from_position", { mode: "number" }).notNull().default(0),
    readPosition: bigint("read_position", { mode: "number" }).notNull().default(0),
    /** Whether its messages stay quiet for them. */
    muted: boolean("muted").notNull().default(false),
  },
  (table) => [primaryKey({ columns: [table.groupId, table.userId] }), index("study_group_member_user_idx").on(table.userId)],
);
