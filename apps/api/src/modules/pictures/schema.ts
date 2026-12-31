import { pictureKinds } from "@budlearn/contracts";
import { pgTable, text, unique, uuid } from "drizzle-orm/pg-core";
import { ownerId } from "../../infra/db/owner.ts";

/** Which pictures are in file storage. */
export const picture = pgTable(
  "picture",
  {
    id: uuid("id").primaryKey(),
    userId: ownerId(),
    kind: text("kind", { enum: pictureKinds }).notNull(),
  },
  (table) => [unique("picture_user_kind").on(table.userId, table.kind)],
);
