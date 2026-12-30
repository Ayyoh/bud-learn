import type { AchievementKey } from "@budlearn/contracts";
import { date, integer, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { ownerId } from "../../infra/db/owner.ts";

// None of this points at the quizzes, cards or steps behind it, so deleting those never takes a reward back.

const counter = (name: string) => integer(name).notNull().default(0);

/** What a student earned and did on one day where they are. Totals, levels and streaks are added up from these. */
export const studyDay = pgTable(
  "study_day",
  {
    userId: ownerId(),
    date: date("date", { mode: "string" }).notNull(),
    xp: counter("xp"),
    quizzes: counter("quizzes"),
    goodQuizzes: counter("good_quizzes"),
    perfectQuizzes: counter("perfect_quizzes"),
    rightAnswers: counter("right_answers"),
    cards: counter("cards"),
    tasks: counter("tasks"),
  },
  (table) => [primaryKey({ columns: [table.userId, table.date] })],
);

/** The last day each thing was rewarded, so that repeating it doesn't earn more. */
export const rewardClaim = pgTable(
  "reward_claim",
  {
    userId: ownerId(),
    kind: text("kind", { enum: ["answer", "card", "task", "quiz", "good_quiz", "perfect_quiz"] }).notNull(),
    itemId: uuid("item_id").notNull(),
    date: date("date", { mode: "string" }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.kind, table.itemId] })],
);

export const wallet = pgTable("wallet", {
  userId: ownerId().primaryKey(),
  coins: integer("coins").notNull(),
});

export const unlockedAchievement = pgTable(
  "unlocked_achievement",
  {
    userId: ownerId(),
    key: text("key").$type<AchievementKey>().notNull(),
    unlockedAt: timestamp("unlocked_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.key] })],
);
