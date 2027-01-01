import { difficulties, type QuestionType, type StudySource } from "@budlearn/contracts";
import { sql } from "drizzle-orm";
import { index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { listPosition, timestamps } from "../../infra/db/columns.ts";
import { ownerId } from "../../infra/db/owner.ts";
import { document } from "../documents/schema.ts";
import { topic } from "../subjects/schema.ts";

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
    /**
     * What the student asked for, kept so a failed set can be tried again. "own" means they wrote it themselves, and
     * "shared" that it is a copy of a friend's.
     */
    source: jsonb("source").$type<StudySource | { kind: "own" } | { kind: "shared"; from: string }>().notNull(),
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

/** For tables that hold what is inside a quiz or deck. */
export const studySetId = () =>
  uuid("set_id")
    .notNull()
    .references(() => studySet.id, { onDelete: "cascade" });
