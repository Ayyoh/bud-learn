import { sql } from "drizzle-orm";
import { index, pgTable, primaryKey, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { ownerId } from "../../infra/db/owner.ts";
import { user } from "../auth/schema.ts";

const otherId = (name: string) =>
  text(name)
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });

/** Two students, whichever of them asked. A request until it is accepted. */
export const friendship = pgTable(
  "friendship",
  {
    /** Who asked. */
    userId: ownerId(),
    friendId: otherId("friend_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.friendId] }),
    // One row for a pair, not one for each direction.
    uniqueIndex("friendship_pair_idx").on(sql`least(${table.userId}, ${table.friendId})`, sql`greatest(${table.userId}, ${table.friendId})`),
    index("friendship_friend_idx").on(table.friendId),
  ],
);

/** Whose request was declined, and by whom. Only the last time counts. */
export const declinedRequest = pgTable(
  "declined_request",
  {
    userId: ownerId(),
    declinedBy: otherId("declined_by"),
    declinedAt: timestamp("declined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.declinedBy] })],
);

export const block = pgTable(
  "block",
  {
    userId: ownerId(),
    blockedId: otherId("blocked_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.blockedId] }), index("block_blocked_idx").on(table.blockedId)],
);
