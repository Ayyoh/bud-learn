import { pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { listPosition, timestamps } from "../../infra/db/columns.ts";
import { ownerId } from "../../infra/db/owner.ts";

// nameKey is the normalized name, so "Algebra" and " algebra " can't become two records.

export const subject = pgTable(
  "subject",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: ownerId(),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull(),
    listPosition: listPosition(),
    ...timestamps,
  },
  (table) => [uniqueIndex("subject_user_name_idx").on(table.userId, table.nameKey)],
);

export const topic = pgTable(
  "topic",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subject.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull(),
    ...timestamps,
  },
  (table) => [uniqueIndex("topic_subject_name_idx").on(table.subjectId, table.nameKey)],
);
