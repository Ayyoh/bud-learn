import type { ItemKey, Look } from "@budlearn/contracts";
import { jsonb, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
import { ownerId } from "../../infra/db/owner.ts";

export const ownedItem = pgTable(
  "owned_item",
  {
    userId: ownerId(),
    item: text("item").$type<ItemKey>().notNull(),
    boughtAt: timestamp("bought_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.item] })],
);

/** What the student wears. Null is plain. */
export const studentLook = pgTable("student_look", {
  userId: ownerId().primaryKey(),
  border: text("border").$type<Look["border"]>(),
  banner: text("banner").$type<Look["banner"]>(),
  /** Bud can wear any number of them together. */
  outfits: jsonb("outfits").$type<Look["outfits"]>().notNull().default([]),
});
