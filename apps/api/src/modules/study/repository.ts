import type { Difficulty, QuestionType, StudySet } from "@budlearn/contracts";
import { and, asc, count, eq, lte, sql } from "drizzle-orm";
import type { Database, Transaction } from "../../infra/db/client.ts";
import { lockStudent } from "../../infra/db/locks.ts";
import { document, studySet, subject, topic } from "../../infra/db/schema.ts";
import { toTopicRef } from "../subjects/index.ts";

export type StudyKind = typeof studySet.$inferSelect.kind;
export type StudyJob = typeof studySet.$inferSelect;

type Alongside = (tx: Transaction) => Promise<void>;

export interface NewSet {
  kind: StudyKind;
  title: string;
  source: StudyJob["source"];
  /** For a set the student writes. Otherwise it follows from the source. */
  topicId?: string | null;
  focus: string;
  count: number;
  difficulty?: Difficulty;
  questionTypes?: QuestionType[];
}

/** The columns every list and page of quizzes or decks starts from. */
export const setColumns = {
  id: studySet.id,
  title: studySet.title,
  own: sql<boolean>`${studySet.source}->>'kind' = 'own'`,
  sharedBy: sql<string | null>`${studySet.source}->>'from'`,
  topicId: topic.id,
  topicName: topic.name,
  subjectName: subject.name,
  documentId: document.id,
  documentName: document.name,
  status: studySet.status,
  error: studySet.error,
  coverage: studySet.coverage,
  createdAt: studySet.createdAt,
};

interface SetRow {
  id: string;
  title: string;
  own: boolean;
  sharedBy: string | null;
  topicId: string | null;
  topicName: string | null;
  subjectName: string | null;
  documentId: string | null;
  documentName: string | null;
  status: StudySet["status"];
  error: string | null;
  coverage: string | null;
  createdAt: Date;
}

export const toStudySet = (row: SetRow): StudySet => ({
  id: row.id,
  title: row.title,
  own: row.own,
  sharedBy: row.sharedBy,
  topic: toTopicRef(row),
  document: row.documentId && row.documentName ? { id: row.documentId, name: row.documentName } : null,
  status: row.status,
  error: row.error,
  coverage: row.coverage,
  createdAt: row.createdAt.toISOString(),
});

export function createStudyRepository(db: Database) {
  const owned = (userId: string, kind: StudyKind, id: string) =>
    and(eq(studySet.id, id), eq(studySet.userId, userId), eq(studySet.kind, kind));

  return {
    /**
     * Saves the set and queues it for writing, or saves it finished when its contents are given. Null when the student
     * already has as many as they may.
     */
    async create(
      userId: string,
      set: NewSet,
      limits: { kept: number; processing: number },
      saveContents?: (tx: Transaction, id: string) => Promise<void>,
    ): Promise<string | null> {
      return db.transaction(async (tx) => {
        await lockStudent(tx, userId, "studySets");
        const [existing] = await tx
          .select({
            kept: sql<number>`count(*) filter (where ${studySet.kind} = ${set.kind})`.mapWith(Number),
            processing: sql<number>`count(*) filter (where ${studySet.status} = 'processing')`.mapWith(Number),
          })
          .from(studySet)
          .where(eq(studySet.userId, userId));
        if (existing && existing.kept >= limits.kept) return null;
        if (existing && !saveContents && existing.processing >= limits.processing) return null;
        const [row] = await tx
          .insert(studySet)
          .values({
            ...set,
            userId,
            topicId: set.source.kind === "topic" ? set.source.topicId : (set.topicId ?? null),
            documentId: set.source.kind === "document" ? set.source.documentId : null,
            status: saveContents ? "ready" : "processing",
          })
          .returning({ id: studySet.id });
        if (!row) return null;
        await saveContents?.(tx, row.id);
        return row.id;
      });
    },

    async countProcessing(userId: string): Promise<number> {
      const [row] = await db
        .select({ total: count() })
        .from(studySet)
        .where(and(eq(studySet.userId, userId), eq(studySet.status, "processing")));
      return row?.total ?? 0;
    },

    /** `alongside` happens in the same transaction, here and below, and only when there was something to change. */
    delete: (userId: string, kind: StudyKind, id: string, alongside: Alongside): Promise<boolean> =>
      db.transaction(async (tx) => {
        const rows = await tx.delete(studySet).where(owned(userId, kind, id)).returning({ id: studySet.id });
        if (rows.length > 0) await alongside(tx);
        return rows.length > 0;
      }),

    /** Queues a failed set again. False when it doesn't exist or hasn't failed. */
    retry: (userId: string, kind: StudyKind, id: string, alongside: Alongside): Promise<boolean> =>
      db.transaction(async (tx) => {
        const rows = await tx
          .update(studySet)
          .set({ status: "processing", error: null, attempts: 0, availableAt: sql`now()` })
          .where(and(owned(userId, kind, id), eq(studySet.status, "failed")))
          .returning({ id: studySet.id });
        if (rows.length > 0) await alongside(tx);
        return rows.length > 0;
      }),

    // For the worker, which acts on queued sets whoever owns them.

    async findJob(id: string): Promise<StudyJob | null> {
      const [row] = await db.select().from(studySet).where(eq(studySet.id, id));
      return row ?? null;
    },

    /** Takes the next waiting set. Unless it is finished in time, it is offered again. */
    async claim(claimMs: number): Promise<StudyJob | null> {
      return db.transaction(async (tx) => {
        const [next] = await tx
          .select()
          .from(studySet)
          .where(and(eq(studySet.status, "processing"), lte(studySet.availableAt, sql`now()`)))
          .orderBy(asc(studySet.availableAt))
          .limit(1)
          .for("update", { skipLocked: true });
        if (!next) return null;
        const attempts = next.attempts + 1;
        await tx
          .update(studySet)
          .set({ attempts, availableAt: sql`now() + ${claimMs} * interval '1 millisecond'` })
          .where(eq(studySet.id, next.id));
        return { ...next, attempts };
      });
    },

    async release(id: string, delayMs: number): Promise<void> {
      await db
        .update(studySet)
        .set({ availableAt: sql`now() + ${delayMs} * interval '1 millisecond'` })
        .where(eq(studySet.id, id));
    },

    async fail(id: string, message: string, alongside: Alongside): Promise<void> {
      await db.transaction(async (tx) => {
        const rows = await tx
          .update(studySet)
          .set({ status: "failed", error: message })
          .where(eq(studySet.id, id))
          .returning({ id: studySet.id });
        if (rows.length > 0) await alongside(tx);
      });
    },

    /** Marks the set ready and saves its contents together, unless the student deleted it or it is already done. */
    async finish(
      id: string,
      values: { topicId: string | null; coverage: string | null },
      saveContents: (tx: Transaction) => Promise<void>,
    ): Promise<void> {
      await db.transaction(async (tx) => {
        const rows = await tx
          .update(studySet)
          .set({ ...values, status: "ready", error: null })
          .where(and(eq(studySet.id, id), eq(studySet.status, "processing")))
          .returning({ id: studySet.id });
        if (rows.length > 0) await saveContents(tx);
      });
    },
  };
}

export type StudyRepository = ReturnType<typeof createStudyRepository>;
