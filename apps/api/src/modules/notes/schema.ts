import { date, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { timestamps } from "../../infra/db/columns.ts";
import { ownerId } from "../../infra/db/owner.ts";

/** A sticky note on a day. With a time, it is also a reminder. */
export const calendarNote = pgTable(
  "calendar_note",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: ownerId(),
    date: date("date", { mode: "string" }).notNull(),
    time: text("time"),
    text: text("text").notNull(),
    dismissedAt: timestamp("dismissed_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [index("calendar_note_user_date_idx").on(table.userId, table.date)],
);
