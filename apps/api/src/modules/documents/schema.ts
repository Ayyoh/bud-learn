import { index, integer, pgTable, primaryKey, text, timestamp, uuid, vector } from "drizzle-orm/pg-core";
import { listPosition, timestamps } from "../../infra/db/columns.ts";
import { ownerId } from "../../infra/db/owner.ts";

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
