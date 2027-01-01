import { and, desc, eq, sql } from "drizzle-orm";
import type { Database, Transaction } from "../../infra/db/client.ts";
import { flashcard, quizQuestion, sharedSet, studySet, subject, topic } from "../../infra/db/schema.ts";

export function createSharingRepository(db: Database) {
  const forStudent = (userId: string, id: string) => and(eq(sharedSet.id, id), eq(sharedSet.userId, userId));
  const size = sql<number>`case ${studySet.kind}
    when 'quiz' then (select count(*) from ${quizQuestion} where ${quizQuestion.setId} = ${studySet.id})
    else (select count(*) from ${flashcard} where ${flashcard.setId} = ${studySet.id}) end`.mapWith(Number);

  return {
    /** What friends sent, newest first. */
    list: (userId: string) =>
      db
        .select({
          id: sharedSet.id,
          personId: sharedSet.fromId,
          kind: studySet.kind,
          title: studySet.title,
          size,
          createdAt: sharedSet.createdAt,
        })
        .from(sharedSet)
        .innerJoin(studySet, eq(studySet.id, sharedSet.setId))
        .where(eq(sharedSet.userId, userId))
        .orderBy(desc(sharedSet.createdAt)),

    /** One of them, with what a copy needs. */
    async find(userId: string, id: string) {
      const [row] = await db
        .select({ fromId: sharedSet.fromId, set: studySet, topicName: topic.name, subjectName: subject.name })
        .from(sharedSet)
        .innerJoin(studySet, eq(studySet.id, sharedSet.setId))
        .leftJoin(topic, eq(topic.id, studySet.topicId))
        .leftJoin(subject, eq(subject.id, topic.subjectId))
        .where(forStudent(userId, id));
      return row ?? null;
    },

    /** A quiz or deck that was sent in a message, with what a copy needs. */
    async findSet(setId: string) {
      const [row] = await db
        .select({ set: studySet, topicName: topic.name, subjectName: subject.name })
        .from(studySet)
        .leftJoin(topic, eq(topic.id, studySet.topicId))
        .leftJoin(subject, eq(subject.id, topic.subjectId))
        .where(eq(studySet.id, setId));
      return row ?? null;
    },

    /** The title of a finished quiz or deck of the student's own. */
    async titleOf(userId: string, kind: "quiz" | "deck", setId: string): Promise<string | null> {
      const [row] = await db
        .select({ title: studySet.title })
        .from(studySet)
        .where(and(eq(studySet.id, setId), eq(studySet.userId, userId), eq(studySet.kind, kind), eq(studySet.status, "ready")));
      return row?.title ?? null;
    },

    /** False when it is waiting for them already. */
    async add(tx: Transaction, row: { userId: string; fromId: string; setId: string }): Promise<boolean> {
      const rows = await tx.insert(sharedSet).values(row).onConflictDoNothing().returning({ id: sharedSet.id });
      return rows.length > 0;
    },

    async remove(userId: string, id: string, from: Pick<Transaction, "delete"> = db): Promise<boolean> {
      return (await from.delete(sharedSet).where(forStudent(userId, id)).returning({ id: sharedSet.id })).length > 0;
    },
  };
}

export type SharingRepository = ReturnType<typeof createSharingRepository>;
