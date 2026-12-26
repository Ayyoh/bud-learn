import { type Origin, questionTypes } from "@budlearn/contracts";
import { index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { ownerId } from "../../infra/db/owner.ts";
import { studySetId } from "../study/schema.ts";

export const quizQuestion = pgTable(
  "quiz_question",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    setId: studySetId(),
    position: integer("position").notNull(),
    type: text("type", { enum: questionTypes }).notNull(),
    /** The idea being tested, such as "Osmosis". Shows what a student keeps missing. */
    concept: text("concept").notNull(),
    prompt: text("prompt").notNull(),
    options: jsonb("options").$type<string[]>().notNull(),
    answer: text("answer").notNull(),
    /** Other spellings and names that count as right. */
    accepted: jsonb("accepted").$type<string[]>().notNull(),
    explanation: text("explanation").notNull(),
    origin: jsonb("origin").$type<Origin>(),
  },
  (table) => [uniqueIndex("quiz_question_set_position_idx").on(table.setId, table.position)],
);

/** Saved only once every answer is graded. */
export const quizAttempt = pgTable(
  "quiz_attempt",
  {
    id: uuid("id").primaryKey(),
    setId: studySetId(),
    userId: ownerId(),
    /** Percent. */
    score: integer("score").notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("quiz_attempt_set_idx").on(table.setId, table.completedAt),
    index("quiz_attempt_user_idx").on(table.userId, table.completedAt),
  ],
);

export const quizAnswer = pgTable(
  "quiz_answer",
  {
    attemptId: uuid("attempt_id")
      .notNull()
      .references(() => quizAttempt.id, { onDelete: "cascade" }),
    questionId: uuid("question_id")
      .notNull()
      .references(() => quizQuestion.id, { onDelete: "cascade" }),
    response: text("response").notNull(),
    verdict: text("verdict", { enum: ["correct", "partial", "incorrect"] }).notNull(),
    feedback: text("feedback").notNull().default(""),
  },
  (table) => [
    primaryKey({ columns: [table.attemptId, table.questionId] }),
    index("quiz_answer_question_idx").on(table.questionId),
  ],
);
