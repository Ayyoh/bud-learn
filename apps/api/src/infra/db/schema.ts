import {
  type BoardItem,
  difficulties,
  learningLevels,
  NEW_CARD,
  type Origin,
  planActivities,
  questionTypes,
  type QuestionType,
  reviewRatings,
  type Source,
  type StudySource,
} from "@budlearn/contracts";
import {
  bigint,
  bigserial,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  vector,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

// These four tables are read and written by Better Auth, which looks them up by export name.

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  ...timestamps,
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    ...timestamps,
  },
  (table) => [index("session_user_id_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    ...timestamps,
  },
  (table) => [index("account_user_id_idx").on(table.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ...timestamps,
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

const ownerId = () =>
  text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });

export const learnerProfile = pgTable("learner_profile", {
  userId: ownerId().primaryKey(),
  level: text("level", { enum: learningLevels }),
  about: text("about").notNull().default(""),
  ...timestamps,
});

// nameKey is the normalized name, so "Algebra" and " algebra " can't become two records.

/** Where the student dragged it to in its list. Empty until they sort the list, and for anything added since. */
const listPosition = () => integer("list_position");

export const subject = pgTable(
  "subject",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: ownerId(),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull(),
    listPosition: listPosition(),
    ...timestamps,
  },
  (table) => [uniqueIndex("subject_user_name_idx").on(table.userId, table.nameKey)],
);

export const topic = pgTable(
  "topic",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subject.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull(),
    ...timestamps,
  },
  (table) => [uniqueIndex("topic_subject_name_idx").on(table.subjectId, table.nameKey)],
);

export const document = pgTable(
  "document",
  {
    id: uuid("id").primaryKey(),
    userId: ownerId(),
    name: text("name").notNull(),
    format: text("format", { enum: ["pdf", "docx", "text", "png", "jpeg"] }).notNull(),
    size: integer("size").notNull(),
    status: text("status", { enum: ["processing", "ready", "failed"] }).notNull().default("processing"),
    error: text("error"),
    pageCount: integer("page_count"),
    guideStatus: text("guide_status", { enum: ["none", "processing", "ready", "failed"] }).notNull().default("none"),
    guide: text("guide").notNull().default(""),
    guideCoverage: text("guide_coverage"),
    guideError: text("guide_error"),
    listPosition: listPosition(),
    ...timestamps,
  },
  (table) => [index("document_user_created_idx").on(table.userId, table.createdAt)],
);

/** Searched by exact distance within one student's documents, which stays fast without a vector index. */
export const documentChunk = pgTable(
  "document_chunk",
  {
    documentId: uuid("document_id")
      .notNull()
      .references(() => document.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    page: integer("page"),
    content: text("content").notNull(),
    // Size of the vectors produced by ai/embedder.ts.
    embedding: vector("embedding", { dimensions: 384 }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.documentId, table.position] })],
);

/** Work waiting for the worker. A row is deleted once its job succeeds or is given up on. */
export const documentJob = pgTable(
  "document_job",
  {
    documentId: uuid("document_id")
      .notNull()
      .references(() => document.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["index", "guide"] }).notNull(),
    attempts: integer("attempts").notNull().default(0),
    /** While a worker holds the job this is when its claim runs out, so a crash can't lose the job. */
    availableAt: timestamp("available_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.documentId, table.kind] }),
    index("document_job_available_idx").on(table.availableAt),
  ],
);

export const conversation = pgTable(
  "conversation",
  {
    id: uuid("id").primaryKey(),
    userId: ownerId(),
    topicId: uuid("topic_id").references(() => topic.id, { onDelete: "set null" }),
    /** Set for a conversation that lives on a document's page. It is deleted with the document. */
    documentId: uuid("document_id").references(() => document.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    /** Condensed form of every message up to and including summarizedThrough. */
    summary: text("summary").notNull().default(""),
    summarizedThrough: bigint("summarized_through", { mode: "number" }).notNull().default(0),
    ...timestamps,
  },
  (table) => [
    index("conversation_user_updated_idx").on(table.userId, table.updatedAt),
    index("conversation_topic_idx").on(table.topicId),
    index("conversation_document_idx").on(table.documentId),
  ],
);

export const message = pgTable(
  "message",
  {
    id: uuid("id").primaryKey(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversation.id, { onDelete: "cascade" }),
    position: bigserial("position", { mode: "number" }).notNull(),
    role: text("role", { enum: ["user", "assistant"] }).notNull(),
    content: text("content").notNull(),
    /** Document passages this answer cites. */
    sources: jsonb("sources").$type<Source[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("message_conversation_position_idx").on(table.conversationId, table.position)],
);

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

/**
 * A quiz or flashcard deck, and its place in the worker's queue: while status is "processing", availableAt says when
 * a worker may take it. A worker that takes one moves availableAt ahead, so a crash can't lose the work.
 */
export const studySet = pgTable(
  "study_set",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: ownerId(),
    kind: text("kind", { enum: ["quiz", "deck"] }).notNull(),
    title: text("title").notNull(),
    /** What the student asked for, kept so a failed set can be tried again. "own" means they wrote it themselves. */
    source: jsonb("source").$type<StudySource | { kind: "own" }>().notNull(),
    focus: text("focus").notNull(),
    /** How many questions or cards were asked for. */
    count: integer("count").notNull(),
    /** Quizzes only. */
    difficulty: text("difficulty", { enum: difficulties }),
    /** Quizzes only. */
    questionTypes: jsonb("question_types").$type<QuestionType[]>(),
    topicId: uuid("topic_id").references(() => topic.id, { onDelete: "set null" }),
    documentId: uuid("document_id").references(() => document.id, { onDelete: "set null" }),
    status: text("status", { enum: ["processing", "ready", "failed"] }).notNull().default("processing"),
    error: text("error"),
    coverage: text("coverage"),
    attempts: integer("attempts").notNull().default(0),
    availableAt: timestamp("available_at", { withTimezone: true }).notNull().defaultNow(),
    listPosition: listPosition(),
    ...timestamps,
  },
  (table) => [
    index("study_set_user_kind_created_idx").on(table.userId, table.kind, table.createdAt),
    index("study_set_queue_idx").on(table.availableAt).where(sql`${table.status} = 'processing'`),
    index("study_set_topic_idx").on(table.topicId),
    index("study_set_document_idx").on(table.documentId),
  ],
);

const studySetId = () =>
  uuid("set_id")
    .notNull()
    .references(() => studySet.id, { onDelete: "cascade" });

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

export const flashcard = pgTable(
  "flashcard",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    setId: studySetId(),
    position: integer("position").notNull(),
    front: text("front").notNull(),
    back: text("back").notNull(),
    difficulty: text("difficulty", { enum: difficulties }).notNull(),
    origin: jsonb("origin").$type<Origin>(),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull().defaultNow(),
    intervalDays: integer("interval_days").notNull().default(NEW_CARD.intervalDays),
    ease: real("ease").notNull().default(NEW_CARD.ease),
    streak: integer("streak").notNull().default(NEW_CARD.streak),
    reviewCount: integer("review_count").notNull().default(0),
    missedCount: integer("missed_count").notNull().default(0),
  },
  (table) => [
    uniqueIndex("flashcard_set_position_idx").on(table.setId, table.position),
    index("flashcard_due_idx").on(table.setId, table.dueAt),
  ],
);

/** Every time a student rated a card. */
export const flashcardReview = pgTable(
  "flashcard_review",
  {
    id: uuid("id").primaryKey(),
    cardId: uuid("card_id")
      .notNull()
      .references(() => flashcard.id, { onDelete: "cascade" }),
    rating: text("rating", { enum: reviewRatings }).notNull(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("flashcard_review_card_idx").on(table.cardId, table.reviewedAt)],
);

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

/** A sticky note on a day. With a time, it is also a reminder. */
export const calendarNote = pgTable(
  "calendar_note",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: ownerId(),
    date: date("date", { mode: "string" }).notNull(),
    time: text("time"),
    text: text("text").notNull(),
    dismissedAt: timestamp("dismissed_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [index("calendar_note_user_date_idx").on(table.userId, table.date)],
);

/** One row per tutor reply. Counts toward the daily limit and records real token use. */
export const tutorUsage = pgTable(
  "tutor_usage",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: ownerId(),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("tutor_usage_user_created_idx").on(table.userId, table.createdAt)],
);
