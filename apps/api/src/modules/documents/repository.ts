import type { Document, DocumentDetail } from "@budlearn/contracts";
import { and, asc, cosineDistance, count, desc, eq, inArray, lte, sql } from "drizzle-orm";
import type { Database, Transaction } from "../../infra/db/client.ts";
import { lockStudent } from "../../infra/db/locks.ts";
import { document, documentChunk, documentJob } from "../../infra/db/schema.ts";
import type { Chunk } from "./chunk.ts";
import type { DocumentFormat } from "./format.ts";

const INSERT_BATCH = 200;

export type JobKind = typeof documentJob.$inferSelect.kind;
export interface Job {
  documentId: string;
  kind: JobKind;
  attempts: number;
}
export interface Passage extends Chunk {
  documentId: string;
  documentName: string;
}
export interface NewDocument {
  id: string;
  name: string;
  format: DocumentFormat;
  size: number;
}

/** Happens in the same transaction, and only if the document still exists. */
type Alongside = (tx: Transaction, document: Pick<Row, "userId" | "name">) => Promise<void>;

type Row = typeof document.$inferSelect;
const toDocument = ({ id, name, size, status, error, pageCount, createdAt }: Row): Document => ({
  id,
  name,
  size,
  status,
  error,
  pageCount,
  createdAt: createdAt.toISOString(),
});

export function createDocumentRepository(db: Database) {
  const owned = (userId: string, id: string) => and(eq(document.id, id), eq(document.userId, userId));
  // Transactions touch the document before its job, the order a deletion uses, so they can't deadlock.
  const isJob = ({ documentId, kind }: Pick<Job, "documentId" | "kind">) =>
    and(eq(documentJob.documentId, documentId), eq(documentJob.kind, kind));

  const owner = { userId: document.userId, name: document.name };

  return {
    async list(userId: string): Promise<Document[]> {
      const rows = await db
        .select()
        .from(document)
        .where(eq(document.userId, userId))
        .orderBy(sql`${document.listPosition} nulls first`, desc(document.createdAt));
      return rows.map(toDocument);
    },

    async find(userId: string, id: string): Promise<(DocumentDetail & { format: DocumentFormat }) | null> {
      const [row] = await db.select().from(document).where(owned(userId, id));
      if (!row) return null;
      return {
        ...toDocument(row),
        format: row.format,
        guide: { status: row.guideStatus, content: row.guide, coverage: row.guideCoverage, error: row.guideError },
      };
    },

    async readyNames(userId: string): Promise<string[]> {
      const rows = await db
        .select({ name: document.name })
        .from(document)
        .where(and(eq(document.userId, userId), eq(document.status, "ready")))
        .orderBy(desc(document.createdAt));
      return rows.map(({ name }) => name);
    },

    /** Saves the document and queues it for processing. False when the student already has `limit` documents. */
    async create(userId: string, values: NewDocument, limit: number): Promise<boolean> {
      return db.transaction(async (tx) => {
        await lockStudent(tx, userId, "documents");
        const [existing] = await tx.select({ total: count() }).from(document).where(eq(document.userId, userId));
        if ((existing?.total ?? 0) >= limit) return false;
        await tx.insert(document).values({ ...values, userId });
        await tx.insert(documentJob).values({ documentId: values.id, kind: "index" });
        return true;
      });
    },

    async delete(userId: string, id: string, alongside: Alongside): Promise<void> {
      await db.transaction(async (tx) => {
        const [row] = await tx.delete(document).where(owned(userId, id)).returning(owner);
        if (row) await alongside(tx, row);
      });
    },

    /** Queues a study guide, unless one exists or is on its way. */
    async requestGuide(userId: string, id: string, alongside: Alongside): Promise<void> {
      await db.transaction(async (tx) => {
        const [row] = await tx
          .update(document)
          .set({ guideStatus: "processing", guideError: null })
          .where(
            and(owned(userId, id), eq(document.status, "ready"), inArray(document.guideStatus, ["none", "failed"])),
          )
          .returning(owner);
        if (!row) return;
        await tx.insert(documentJob).values({ documentId: id, kind: "guide" });
        await alongside(tx, row);
      });
    },

    /** The passages closest in meaning, from one document or all of the student's. */
    async search(
      userId: string,
      embedding: number[],
      { documentId, limit }: { documentId?: string | undefined; limit: number },
    ): Promise<Passage[]> {
      return db
        .select({
          documentId: document.id,
          documentName: document.name,
          page: documentChunk.page,
          content: documentChunk.content,
        })
        .from(documentChunk)
        .innerJoin(document, eq(document.id, documentChunk.documentId))
        .where(
          and(
            eq(document.userId, userId),
            eq(document.status, "ready"),
            documentId ? eq(document.id, documentId) : undefined,
          ),
        )
        .orderBy(cosineDistance(documentChunk.embedding, embedding))
        .limit(limit);
    },

    // For the worker, which acts on queued documents whoever owns them.

    /** Takes the next waiting job. Unless the claim is extended or finished in time, it is offered again. */
    async claimJob(claimMs: number): Promise<Job | null> {
      return db.transaction(async (tx) => {
        const [next] = await tx
          .select()
          .from(documentJob)
          .where(lte(documentJob.availableAt, sql`now()`))
          .orderBy(asc(documentJob.availableAt))
          .limit(1)
          .for("update", { skipLocked: true });
        if (!next) return null;
        const attempts = next.attempts + 1;
        await tx
          .update(documentJob)
          .set({ attempts, availableAt: sql`now() + ${claimMs} * interval '1 millisecond'` })
          .where(isJob(next));
        return { documentId: next.documentId, kind: next.kind, attempts };
      });
    },

    async extendClaim(job: Job, claimMs: number): Promise<void> {
      await db
        .update(documentJob)
        .set({ availableAt: sql`now() + ${claimMs} * interval '1 millisecond'` })
        .where(isJob(job));
    },

    async failJob(job: Job, message: string, alongside: Alongside): Promise<void> {
      const failure: Partial<Row> =
        job.kind === "index"
          ? { status: "failed", error: message }
          : { guideStatus: "failed", guideError: message };
      await db.transaction(async (tx) => {
        const [row] = await tx.update(document).set(failure).where(eq(document.id, job.documentId)).returning(owner);
        await tx.delete(documentJob).where(isJob(job));
        if (row) await alongside(tx, row);
      });
    },

    async findForJob(id: string) {
      const [row] = await db
        .select({ userId: document.userId, name: document.name, format: document.format })
        .from(document)
        .where(eq(document.id, id));
      return row ?? null;
    },

    async chunks(documentId: string): Promise<Chunk[]> {
      return db
        .select({ page: documentChunk.page, content: documentChunk.content })
        .from(documentChunk)
        .where(eq(documentChunk.documentId, documentId))
        .orderBy(asc(documentChunk.position));
    },

    async saveIndex(
      job: Job,
      pageCount: number | null,
      chunks: (Chunk & { embedding: number[] })[],
      alongside: Alongside,
    ): Promise<void> {
      await db.transaction(async (tx) => {
        // Finds nothing if the student deleted the document while it was being processed.
        const [row] = await tx
          .update(document)
          .set({ status: "ready", error: null, pageCount })
          .where(eq(document.id, job.documentId))
          .returning(owner);
        if (!row) return;
        await tx.delete(documentChunk).where(eq(documentChunk.documentId, job.documentId));
        for (let start = 0; start < chunks.length; start += INSERT_BATCH) {
          const batch = chunks.slice(start, start + INSERT_BATCH);
          await tx
            .insert(documentChunk)
            .values(batch.map((chunk, index) => ({ ...chunk, documentId: job.documentId, position: start + index })));
        }
        await tx.delete(documentJob).where(isJob(job));
        await alongside(tx, row);
      });
    },

    async saveGuide(job: Job, guide: string, guideCoverage: string | null, alongside: Alongside): Promise<void> {
      await db.transaction(async (tx) => {
        const [row] = await tx
          .update(document)
          .set({ guideStatus: "ready", guide, guideCoverage, guideError: null })
          .where(eq(document.id, job.documentId))
          .returning(owner);
        await tx.delete(documentJob).where(isJob(job));
        if (row) await alongside(tx, row);
      });
    },
  };
}

export type DocumentRepository = ReturnType<typeof createDocumentRepository>;
