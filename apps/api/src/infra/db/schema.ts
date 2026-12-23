import { type BoardItem, learningLevels, type Source } from "@budlearn/contracts";
import {
  bigint,
  bigserial,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  vector,
} from "drizzle-orm/pg-core";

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

export const subject = pgTable(
  "subject",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: ownerId(),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull(),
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
