import type { Conversation, SendMessage, TutorMessage } from "@budlearn/contracts";
import { and, asc, count, desc, eq, gt, isNull, lt, sql } from "drizzle-orm";
import type { Database } from "../../infra/db/client.ts";
import { lockStudent } from "../../infra/db/locks.ts";
import { conversation, document, message, subject, topic, tutorUsage } from "../../infra/db/schema.ts";
import { toTopicRef } from "../subjects/index.ts";

const TITLE_LENGTH = 60;
const DAY_MS = 24 * 60 * 60 * 1000;

export type StoredMessage = Pick<typeof message.$inferSelect, "id" | "role" | "content" | "sources" | "position">;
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
        documentId: document.id,
        documentName: document.name,
      })
      .from(conversation)
      .leftJoin(topic, eq(topic.id, conversation.topicId))
      .leftJoin(subject, eq(subject.id, topic.subjectId))
      .leftJoin(document, eq(document.id, conversation.documentId));

  type Row = Awaited<ReturnType<typeof selectConversations>>[number];
  const toConversation = (row: Row): StoredConversation => {
    const { topicId, topicName, subjectName, documentId, documentName, updatedAt, ...rest } = row;
    return {
      ...rest,
      updatedAt: updatedAt.toISOString(),
      topic: toTopicRef({ topicId, topicName, subjectName }),
      document: documentId && documentName ? { id: documentId, name: documentName } : null,
    };
  };
  const owned = (userId: string, id: string) => and(eq(conversation.id, id), eq(conversation.userId, userId));

  async function find(userId: string, id: string): Promise<StoredConversation | null> {
    const [row] = await selectConversations().where(owned(userId, id));
    return row ? toConversation(row) : null;
  }

  return {
    find,

    /** All of them, latest first. Conversations about a document are left out: they are found on the document's page. */
    async list(userId: string): Promise<Conversation[]> {
      const rows = await selectConversations()
        .where(and(eq(conversation.userId, userId), isNull(conversation.documentId)))
        .orderBy(desc(conversation.updatedAt));
      return rows.map((row) => {
        const { id, title, topic: assigned, document: about, updatedAt } = toConversation(row);
        return { id, title, topic: assigned, document: about, updatedAt };
      });
    },

    /** The conversation shown on a document's page: the latest one about it. */
    async findIdForDocument(userId: string, documentId: string): Promise<string | null> {
      const [row] = await db
        .select({ id: conversation.id })
        .from(conversation)
        .where(and(eq(conversation.userId, userId), eq(conversation.documentId, documentId)))
        .orderBy(desc(conversation.updatedAt))
        .limit(1);
      return row?.id ?? null;
    },

    /** The conversation that studying a topic continues: the latest one, leaving out those on a document's page. */
    async findIdForTopic(userId: string, topicId: string): Promise<string | null> {
      const [row] = await db
        .select({ id: conversation.id })
        .from(conversation)
        .where(and(eq(conversation.userId, userId), eq(conversation.topicId, topicId), isNull(conversation.documentId)))
        .orderBy(desc(conversation.updatedAt))
        .limit(1);
      return row?.id ?? null;
    },

    /** Callers must have checked that the student owns the conversation. */
    async messages(conversationId: string, afterPosition = 0): Promise<StoredMessage[]> {
      return db
        .select({
          id: message.id,
          role: message.role,
          content: message.content,
          sources: message.sources,
          position: message.position,
        })
        .from(message)
        .where(and(eq(message.conversationId, conversationId), gt(message.position, afterPosition)))
        .orderBy(asc(message.position));
    },

    /** An answer the tutor gave the student, with the question before it. */
    async findAnswer(userId: string, messageId: string): Promise<{ question: string; text: string } | null> {
      const [answer] = await db
        .select({ text: message.content, conversationId: message.conversationId, position: message.position })
        .from(message)
        .innerJoin(conversation, eq(conversation.id, message.conversationId))
        .where(and(eq(message.id, messageId), eq(message.role, "assistant"), eq(conversation.userId, userId)));
      if (!answer) return null;
      const [asked] = await db
        .select({ text: message.content })
        .from(message)
        .where(and(eq(message.conversationId, answer.conversationId), eq(message.role, "user"), lt(message.position, answer.position)))
        .orderBy(desc(message.position))
        .limit(1);
      return { question: asked?.text ?? "", text: answer.text };
    },

    /**
     * Saves the student's message, starting the conversation if needed. Resending a saved message removes
     * everything after it instead. Returns false if the ids belong to something the student can't use.
     */
    async saveQuestion(userId: string, input: SendMessage): Promise<boolean> {
      const { conversationId, messageId, text, topicId, documentId } = input;
      return db.transaction(async (tx) => {
        const [existing] = await tx.select().from(message).where(eq(message.id, messageId));
        if (existing && existing.conversationId !== conversationId) return false;

        await tx
          .insert(conversation)
          .values({ id: conversationId, userId, title: titleFrom(text), topicId, documentId })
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

    async saveAnswer(conversationId: string, answer: Omit<TutorMessage, "role">): Promise<void> {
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
        await lockStudent(tx, userId, "tutorUsage");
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
