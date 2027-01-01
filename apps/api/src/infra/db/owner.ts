import { text } from "drizzle-orm/pg-core";
import { user } from "../../modules/auth/schema.ts";

/** The student a row belongs to. It is deleted with their account. */
export const ownerId = () =>
  text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });
