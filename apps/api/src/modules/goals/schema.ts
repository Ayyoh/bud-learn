import { date, integer, pgTable, primaryKey, uuid } from "drizzle-orm/pg-core";
import { ownerId } from "../../infra/db/owner.ts";
import { studyGroup } from "../groups/schema.ts";

/** What a group aims for from a week on, until a later week says something else. */
export const groupGoal = pgTable(
  "group_goal",
  {
    groupId: uuid("group_id")
      .notNull()
      .references(() => studyGroup.id, { onDelete: "cascade" }),
    /** A Monday. */
    week: date("week", { mode: "string" }).notNull(),
    /** Null from the week it was turned off. */
    target: integer("target"),
  },
  (table) => [primaryKey({ columns: [table.groupId, table.week] })],
);

/** Who had their coins for a week. It names no group, so being in many of them doesn't pay more. */
export const groupGoalReward = pgTable("group_goal_reward", { userId: ownerId(), week: date("week", { mode: "string" }).notNull() }, (table) => [
  primaryKey({ columns: [table.userId, table.week] }),
]);
