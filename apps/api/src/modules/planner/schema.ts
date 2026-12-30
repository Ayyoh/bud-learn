import { planActivities } from "@budlearn/contracts";
import { boolean, date, index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { ownerId } from "../../infra/db/owner.ts";
import { topic } from "../subjects/schema.ts";

/** A plan for some days in a row, made by AI or by the student. */
export const studySchedule = pgTable(
  "study_schedule",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: ownerId(),
    title: text("title").notNull(),
    startDate: date("start_date", { mode: "string" }).notNull(),
    endDate: date("end_date", { mode: "string" }).notNull(),
    /** Position in the website's list of schedule colors. */
    color: integer("color").notNull(),
    // What AI planned it from, and when it last did. Null for one the student made.
    goal: text("goal"),
    minutesPerDay: integer("minutes_per_day"),
    madeAt: timestamp("made_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("study_schedule_user_start_idx").on(table.userId, table.startDate)],
);

export const studyTask = pgTable(
  "study_task",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: ownerId(),
    scheduleId: uuid("schedule_id")
      .notNull()
      .references(() => studySchedule.id, { onDelete: "cascade" }),
    /** A calendar day where the student is. */
    date: date("date", { mode: "string" }).notNull(),
    /** Such as 15:30, where the student is. */
    time: text("time"),
    position: integer("position").notNull(),
    activity: text("activity", { enum: planActivities }).notNull(),
    focus: text("focus").notNull(),
    reason: text("reason").notNull(),
    minutes: integer("minutes").notNull(),
    topicId: uuid("topic_id").references(() => topic.id, { onDelete: "set null" }),
    /** False once the student writes or edits it, which protects it when AI plans again. */
    byAi: boolean("by_ai").notNull(),
    /** Set only when the student ticks the task off. */
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => [
    index("study_task_user_date_idx").on(table.userId, table.date),
    index("study_task_schedule_idx").on(table.scheduleId),
    index("study_task_topic_idx").on(table.topicId),
  ],
);
