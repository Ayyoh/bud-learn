import type { Source } from "@budlearn/contracts";
import { bigint, bigserial, index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { timestamps } from "../../infra/db/columns.ts";
import { ownerId } from "../../infra/db/owner.ts";
import { document } from "../documents/schema.ts";
import { topic } from "../subjects/schema.ts";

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
