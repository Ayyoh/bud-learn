import type { Subject } from "@budlearn/contracts";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { Database } from "../../infra/db/client.ts";
import { subject, topic } from "../../infra/db/schema.ts";

const nameKey = (name: string) => name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();

export function createSubjectRepository(db: Database) {
  const ownedSubjectIds = (userId: string) =>
    db.select({ id: subject.id }).from(subject).where(eq(subject.userId, userId));

  return {
    async list(userId: string): Promise<Subject[]> {
      const rows = await db
        .select({
          id: subject.id,
          name: subject.name,
          createdAt: subject.createdAt,
          topicId: topic.id,
          topicName: topic.name,
        })
        .from(subject)
        .leftJoin(topic, eq(topic.subjectId, subject.id))
        .where(eq(subject.userId, userId))
        .orderBy(sql`${subject.listPosition} nulls first`, asc(subject.nameKey), asc(topic.nameKey));

      const subjects = new Map<string, Subject>();
      for (const { id, name, createdAt, topicId, topicName } of rows) {
        const entry = subjects.get(id) ?? { id, name, createdAt: createdAt.toISOString(), topics: [] };
        if (topicId && topicName) entry.topics.push({ id: topicId, name: topicName });
        subjects.set(id, entry);
      }
      return [...subjects.values()];
    },

    /** False when the student already has a subject with this name. */
    async createSubject(userId: string, name: string): Promise<boolean> {
      const rows = await db
        .insert(subject)
        .values({ userId, name, nameKey: nameKey(name) })
        .onConflictDoNothing()
        .returning({ id: subject.id });
      return rows.length > 0;
    },

    async createTopic(userId: string, subjectId: string, name: string): Promise<"created" | "duplicate" | "no-subject"> {
      const [owned] = await db
        .select({ id: subject.id })
        .from(subject)
        .where(and(eq(subject.id, subjectId), eq(subject.userId, userId)));
      if (!owned) return "no-subject";
      const rows = await db
        .insert(topic)
        .values({ subjectId, name, nameKey: nameKey(name) })
        .onConflictDoNothing()
        .returning({ id: topic.id });
      return rows.length > 0 ? "created" : "duplicate";
    },

    async deleteSubject(userId: string, id: string): Promise<boolean> {
      const rows = await db
        .delete(subject)
        .where(and(eq(subject.id, id), eq(subject.userId, userId)))
        .returning({ id: subject.id });
      return rows.length > 0;
    },

    async deleteTopic(userId: string, id: string): Promise<boolean> {
      const rows = await db
        .delete(topic)
        .where(and(eq(topic.id, id), inArray(topic.subjectId, ownedSubjectIds(userId))))
        .returning({ id: topic.id });
      return rows.length > 0;
    },

    async ownsTopic(userId: string, id: string): Promise<boolean> {
      const rows = await db
        .select({ id: topic.id })
        .from(topic)
        .where(and(eq(topic.id, id), inArray(topic.subjectId, ownedSubjectIds(userId))));
      return rows.length > 0;
    },

    /** Reuses matching records, whatever their capitalization or spacing. */
    async findOrCreateTopic(userId: string, subjectName: string, topicName: string): Promise<string> {
      return db.transaction(async (tx) => {
        const subjectKey = nameKey(subjectName);
        const topicKey = nameKey(topicName);
        await tx.insert(subject).values({ userId, name: subjectName, nameKey: subjectKey }).onConflictDoNothing();
        const [parent] = await tx
          .select({ id: subject.id })
          .from(subject)
          .where(and(eq(subject.userId, userId), eq(subject.nameKey, subjectKey)));
        if (!parent) throw new Error("Subject could not be saved.");

        await tx.insert(topic).values({ subjectId: parent.id, name: topicName, nameKey: topicKey }).onConflictDoNothing();
        const [found] = await tx
          .select({ id: topic.id })
          .from(topic)
          .where(and(eq(topic.subjectId, parent.id), eq(topic.nameKey, topicKey)));
        if (!found) throw new Error("Topic could not be saved.");
        return found.id;
      });
    },
  };
}

export type SubjectRepository = ReturnType<typeof createSubjectRepository>;
