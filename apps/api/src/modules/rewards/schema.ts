import type { AchievementKey } from "@budlearn/contracts";
import { date, index, integer, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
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
  /** All coins ever earned, spent or not. */
  earned: counter("earned"),
});

/** Each covers one missed day. */
export const streakFreeze = pgTable(
  "streak_freeze",
  {
    id: uuid("id").primaryKey(),
    userId: ownerId(),
    /** It can't cover a day before this, so a streak that is already lost can't be bought back. */
    boughtOn: date("bought_on", { mode: "string" }).notNull(),
    usedOn: date("used_on", { mode: "string" }),
  },
  (table) => [index("streak_freeze_user_idx").on(table.userId)],
);

/** Makes what is earned worth more for a while. */
export const boost = pgTable(
  "boost",
  {
    id: uuid("id").primaryKey(),
    userId: ownerId(),
    kind: text("kind", { enum: ["xp_boost", "quest_boost"] }).notNull(),
    /** The day it was bought, where the student was. */
    date: date("date", { mode: "string" }).notNull(),
    /** Null when it lasts for the rest of that day. */
    endsAt: timestamp("ends_at", { withTimezone: true }),
  },
  (table) => [index("boost_user_idx").on(table.userId)],
);

export const unlockedAchievement = pgTable(
  "unlocked_achievement",
  {
    userId: ownerId(),
    key: text("key").$type<AchievementKey>().notNull(),
    unlockedAt: timestamp("unlocked_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.key] })],
);
