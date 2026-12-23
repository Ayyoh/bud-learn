import type { Conversation, SendMessage, TutorMessage } from "@budlearn/contracts";
import { and, asc, count, desc, eq, gt, lt, sql } from "drizzle-orm";
import type { Database } from "../../infra/db/client.ts";
import { conversation, message, subject, topic, tutorUsage } from "../../infra/db/schema.ts";

const LIST_LIMIT = 100;
const TITLE_LENGTH = 60;
const DAY_MS = 24 * 60 * 60 * 1000;

export type StoredMessage = Pick<typeof message.$inferSelect, "id" | "role" | "content" | "position">;
export type StoredConversation = Conversation & { summary: string; summarizedThrough: number };

function titleFrom(text: string) {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length <= TITLE_LENGTH ? line : `${line.slice(0, TITLE_LENGTH - 1).trimEnd()}…`;
}

export function createTutorRepository(db: Database) {
  const selectConversations = () =>
    db
      .select({
        id: conversation.id,
        title: conversation.title,
        updatedAt: conversation.updatedAt,
        summary: conversation.summary,
        summarizedThrough: conversation.summarizedThrough,
        topicId: topic.id,
        topicName: topic.name,
        subjectName: subject.name,
      })
      .from(conversation)
      .leftJoin(topic, eq(topic.id, conversation.topicId))
      .leftJoin(subject, eq(subject.id, topic.subjectId));

  type Row = Awaited<ReturnType<typeof selectConversations>>[number];
  const toConversation = ({ topicId, topicName, subjectName, updatedAt, ...row }: Row): StoredConversation => ({
    ...row,
    updatedAt: updatedAt.toISOString(),
    topic: topicId && topicName && subjectName ? { id: topicId, name: topicName, subjectName } : null,
  });
  const owned = (userId: string, id: string) => and(eq(conversation.id, id), eq(conversation.userId, userId));

  async function find(userId: string, id: string): Promise<StoredConversation | null> {
    const [row] = await selectConversations().where(owned(userId, id));
    return row ? toConversation(row) : null;
  }

  return {
    find,

    async list(userId: string): Promise<Conversation[]> {
      const rows = await selectConversations()
        .where(eq(conversation.userId, userId))
        .orderBy(desc(conversation.updatedAt))
        .limit(LIST_LIMIT);
      return rows.map((row) => {
        const { id, title, topic: assigned, updatedAt } = toConversation(row);
        return { id, title, topic: assigned, updatedAt };
      });
    },

    /** Callers must have checked that the student owns the conversation. */
    async messages(conversationId: string, afterPosition = 0): Promise<StoredMessage[]> {
      return db
        .select({ id: message.id, role: message.role, content: message.content, position: message.position })
        .from(message)
        .where(and(eq(message.conversationId, conversationId), gt(message.position, afterPosition)))
        .orderBy(asc(message.position));
    },

    /**
     * Saves the student's message, starting the conversation if needed. Resending a saved message removes
     * everything after it instead. Returns false if the ids belong to something the student can't use.
     */
    async saveQuestion(userId: string, { conversationId, messageId, text, topicId }: SendMessage): Promise<boolean> {
      return db.transaction(async (tx) => {
        const [existing] = await tx.select().from(message).where(eq(message.id, messageId));
        if (existing && existing.conversationId !== conversationId) return false;

        await tx
          .insert(conversation)
          .values({ id: conversationId, userId, title: titleFrom(text), topicId })
          .onConflictDoNothing();
        const [current] = await tx
          .select({ summarizedThrough: conversation.summarizedThrough })
          .from(conversation)
          .where(owned(userId, conversationId))
          .for("update");
        if (!current) return false;

        if (existing) {
          if (existing.role !== "user" || existing.position <= current.summarizedThrough) return false;
          await tx
            .delete(message)
            .where(and(eq(message.conversationId, conversationId), gt(message.position, existing.position)));
        } else {
          await tx.insert(message).values({ id: messageId, conversationId, role: "user", content: text });
        }
        await tx.update(conversation).set({ updatedAt: new Date() }).where(eq(conversation.id, conversationId));
        return true;
      });
    },

    async saveAnswer(conversationId: string, answer: Pick<TutorMessage, "id" | "content">): Promise<void> {
      await db.transaction(async (tx) => {
        // Locks the row, or finds nothing if the student deleted the conversation mid-answer.
        const rows = await tx
          .update(conversation)
          .set({ updatedAt: new Date() })
          .where(eq(conversation.id, conversationId))
          .returning({ id: conversation.id });
        if (rows.length > 0) await tx.insert(message).values({ ...answer, conversationId, role: "assistant" });
      });
    },

    async saveSummary(conversationId: string, summary: string, summarizedThrough: number): Promise<void> {
      await db
        .update(conversation)
        .set({ summary, summarizedThrough, updatedAt: sql`${conversation.updatedAt}` })
        .where(and(eq(conversation.id, conversationId), lt(conversation.summarizedThrough, summarizedThrough)));
    },

    async setTopic(userId: string, id: string, topicId: string | null): Promise<boolean> {
      const rows = await db
        .update(conversation)
        .set({ topicId, updatedAt: sql`${conversation.updatedAt}` })
        .where(owned(userId, id))
        .returning({ id: conversation.id });
      return rows.length > 0;
    },

    async delete(userId: string, id: string): Promise<boolean> {
      const rows = await db.delete(conversation).where(owned(userId, id)).returning({ id: conversation.id });
      return rows.length > 0;
    },

    /** Claims one reply from the student's daily allowance, or returns null when it is used up. */
    async reserveUsage(userId: string, dailyLimit: number): Promise<string | null> {
      return db.transaction(async (tx) => {
        // Serializes one student's requests so parallel sends can't slip past the limit.
        await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`);
        const [used] = await tx
          .select({ total: count() })
          .from(tutorUsage)
          .where(and(eq(tutorUsage.userId, userId), gt(tutorUsage.createdAt, new Date(Date.now() - DAY_MS))));
        if ((used?.total ?? 0) >= dailyLimit) return null;
        const [row] = await tx.insert(tutorUsage).values({ userId }).returning({ id: tutorUsage.id });
        return row?.id ?? null;
      });
    },

    async recordUsage(id: string, tokens: { inputTokens: number | null; outputTokens: number | null }): Promise<void> {
      await db.update(tutorUsage).set(tokens).where(eq(tutorUsage.id, id));
    },

    async releaseUsage(id: string): Promise<void> {
      await db.delete(tutorUsage).where(eq(tutorUsage.id, id));
    },
  };
}

export type TutorRepository = ReturnType<typeof createTutorRepository>;
