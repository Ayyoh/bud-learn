import type { BoardItem } from "@budlearn/contracts";
import { index, jsonb, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { timestamps } from "../../infra/db/columns.ts";
import { ownerId } from "../../infra/db/owner.ts";

export const drawing = pgTable(
  "drawing",
  {
    id: uuid("id").primaryKey(),
    userId: ownerId(),
    name: text("name").notNull(),
    items: jsonb("items").$type<BoardItem[]>().notNull(),
    ...timestamps,
  },
  (table) => [index("drawing_user_updated_idx").on(table.userId, table.updatedAt)],
);
