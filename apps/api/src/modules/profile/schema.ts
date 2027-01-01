import { learningLevels } from "@budlearn/contracts";
import { pgTable, text } from "drizzle-orm/pg-core";
import { timestamps } from "../../infra/db/columns.ts";
import { ownerId } from "../../infra/db/owner.ts";

export const learnerProfile = pgTable("learner_profile", {
  userId: ownerId().primaryKey(),
  level: text("level", { enum: learningLevels }),
  about: text("about").notNull().default(""),
  ...timestamps,
});
