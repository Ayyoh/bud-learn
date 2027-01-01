import type { BattleOutcome, BattleSubject } from "@budlearn/contracts";
import { boolean, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { ownerId } from "../../infra/db/owner.ts";
import { user } from "../auth/schema.ts";

const moment = (name: string) => timestamp(name, { withTimezone: true });
const subject = () => text("subject").$type<BattleSubject>().notNull();

/** Shared by everyone, so neither player knows them from their own quizzes. */
export const battleQuestion = pgTable(
  "battle_question",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    subject: subject(),
    prompt: text("prompt").notNull(),
    /** The prompt without capitals and punctuation, so no question is there twice. */
    promptKey: text("prompt_key").notNull(),
    options: jsonb("options").$type<string[]>().notNull(),
    answer: text("answer").notNull(),
    explanation: text("explanation").notNull(),
    createdAt: moment("created_at").notNull().defaultNow(),
  },
  (table) => [uniqueIndex("battle_question_prompt_idx").on(table.subject, table.promptKey)],
);

/** Asks the worker to write more questions. Each is tried once; the next battle asks again. */
export const battleQuestionRequest = pgTable("battle_question_request", {
  id: uuid("id").primaryKey().defaultRandom(),
  subject: subject(),
  createdAt: moment("created_at").notNull().defaultNow(),
  takenAt: moment("taken_at"),
});

/** Students waiting for an opponent, or with a code for a friend. */
export const battleQueue = pgTable("battle_queue", {
  userId: ownerId().primaryKey(),
  subject: subject(),
  code: text("code").unique(),
  /** The only one who may use the code, when a friend was challenged. */
  challengedId: text("challenged_id").references(() => user.id, { onDelete: "cascade" }),
  declined: boolean("declined").notNull().default(false),
  timeZone: text("time_zone").notNull(),
  joinedAt: moment("joined_at").notNull(),
  seenAt: moment("seen_at").notNull(),
});

export const battle = pgTable("battle", {
  id: uuid("id").primaryKey().defaultRandom(),
  subject: subject(),
  friend: boolean("friend").notNull(),
  rated: boolean("rated").notNull(),
  questionIds: jsonb("question_ids").$type<string[]>().notNull(),
  createdAt: moment("created_at").notNull(),
  startsAt: moment("starts_at").notNull(),
  finishedAt: moment("finished_at"),
  cutShort: boolean("cut_short").notNull().default(false),
});

export const battlePlayer = pgTable(
  "battle_player",
  {
    battleId: uuid("battle_id")
      .notNull()
      .references(() => battle.id, { onDelete: "cascade" }),
    userId: ownerId(),
    timeZone: text("time_zone").notNull(),
    seenAt: moment("seen_at").notNull(),
    gaveUp: boolean("gave_up").notNull().default(false),
    mmrBefore: integer("mmr_before").notNull(),
    mmrChange: integer("mmr_change").notNull().default(0),
    points: integer("points").notNull().default(0),
    outcome: text("outcome").$type<BattleOutcome>(),
  },
  (table) => [primaryKey({ columns: [table.battleId, table.userId] }), index("battle_player_user_idx").on(table.userId)],
);

/** Added for both players when a question opens, which starts its clock, and completed by the answer or when time runs out. */
export const battleAnswer = pgTable(
  "battle_answer",
  {
    battleId: uuid("battle_id")
      .notNull()
      .references(() => battle.id, { onDelete: "cascade" }),
    userId: ownerId(),
    position: integer("position").notNull(),
    questionId: uuid("question_id")
      .notNull()
      .references(() => battleQuestion.id, { onDelete: "cascade" }),
    shownAt: moment("shown_at").notNull(),
    closedAt: moment("closed_at"),
    response: text("response"),
    correct: boolean("correct").notNull().default(false),
    points: integer("points").notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.battleId, table.userId, table.position] }),
    index("battle_answer_user_question_idx").on(table.userId, table.questionId),
  ],
);

/** Only for students who have played a battle that counts. Everyone else is at zero. */
export const battleRating = pgTable("battle_rating", {
  userId: ownerId().primaryKey(),
  mmr: integer("mmr").notNull(),
  best: integer("best").notNull(),
});
