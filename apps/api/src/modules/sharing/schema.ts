import { index, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { ownerId } from "../../infra/db/owner.ts";
import { user } from "../auth/schema.ts";
import { studySetId } from "../study/schema.ts";

/** A quiz or deck waiting for a friend, until they add it or turn it down. */
export const sharedSet = pgTable(
  "shared_set",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Who it is for. */
    userId: ownerId(),
    fromId: text("from_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    setId: studySetId(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("shared_set_once").on(table.userId, table.setId), index("shared_set_set_idx").on(table.setId)],
);
