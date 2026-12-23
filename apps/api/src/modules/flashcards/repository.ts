import { type Deck, type DeckDetail, dueAfter, type Flashcard, nextSchedule, type Review } from "@budlearn/contracts";
import { and, asc, desc, eq, inArray, lte, sql } from "drizzle-orm";
import type { Database } from "../../infra/db/client.ts";
import { document, flashcard, flashcardReview, studySet, subject, topic } from "../../infra/db/schema.ts";
import { setColumns, toStudySet } from "../study/repository.ts";

/** One sitting. Anything left stays due. */
const CARDS_PER_SESSION = 30;
/** Missed at least twice, and in at least a quarter of reviews, so a card that has since been learned drops off. */
const OFTEN_MISSED = { times: 2, share: 0.25 };

type Row = typeof flashcard.$inferSelect;
const toFlashcard = (row: Row): Flashcard => ({
  id: row.id,
  deckId: row.setId,
  front: row.front,
  back: row.back,
  difficulty: row.difficulty,
  origin: row.origin,
  schedule: { dueAt: row.dueAt.toISOString(), intervalDays: row.intervalDays, ease: row.ease, streak: row.streak },
  reviewCount: row.reviewCount,
  missedCount: row.missedCount,
  oftenMissed: row.missedCount >= OFTEN_MISSED.times && row.missedCount / row.reviewCount >= OFTEN_MISSED.share,
});

export function createFlashcardRepository(db: Database) {
  const isDeck = (userId: string, id?: string) =>
    and(eq(studySet.userId, userId), eq(studySet.kind, "deck"), id ? eq(studySet.id, id) : undefined);
  const deckIds = (userId: string, id?: string) =>
    db.select({ id: studySet.id }).from(studySet).where(isDeck(userId, id));

  async function select(userId: string, id?: string): Promise<Deck[]> {
    const rows = await db
      .select({
        ...setColumns,
        cardCount: sql<number>`(select count(*) from ${flashcard} where ${flashcard.setId} = ${studySet.id})`.mapWith(Number),
        dueCount:
          sql<number>`(select count(*) from ${flashcard} where ${flashcard.setId} = ${studySet.id} and ${flashcard.dueAt} <= now())`.mapWith(Number),
      })
      .from(studySet)
      .leftJoin(topic, eq(topic.id, studySet.topicId))
      .leftJoin(subject, eq(subject.id, topic.subjectId))
      .leftJoin(document, eq(document.id, studySet.documentId))
      .where(isDeck(userId, id))
      .orderBy(desc(studySet.createdAt));
    return rows.map(({ cardCount, dueCount, ...row }) => ({ ...toStudySet(row), cardCount, dueCount }));
  }

  return {
    list: (userId: string) => select(userId),

    async find(userId: string, id: string): Promise<DeckDetail | null> {
      const [deck] = await select(userId, id);
      if (!deck) return null;
      const cards = await db.select().from(flashcard).where(eq(flashcard.setId, id)).orderBy(asc(flashcard.position));
      return { ...deck, cards: cards.map(toFlashcard) };
    },

    /** Cards waiting for review, longest overdue first, from one deck or all of them. */
    async due(userId: string, deckId?: string): Promise<Flashcard[]> {
      const cards = await db
        .select()
        .from(flashcard)
        .where(and(inArray(flashcard.setId, deckIds(userId, deckId)), lte(flashcard.dueAt, sql`now()`)))
        .orderBy(asc(flashcard.dueAt), asc(flashcard.setId), asc(flashcard.position))
        .limit(CARDS_PER_SESSION);
      return cards.map(toFlashcard);
    },

    /** Records the rating and schedules the next review. Sending the same review again changes nothing. */
    async review(userId: string, cardId: string, { id, rating }: Review, now = new Date()): Promise<Flashcard | null> {
      return db.transaction(async (tx) => {
        const [card] = await tx
          .select()
          .from(flashcard)
          .where(and(eq(flashcard.id, cardId), inArray(flashcard.setId, deckIds(userId))))
          .for("update");
        if (!card) return null;
        const recorded = await tx
          .insert(flashcardReview)
          .values({ id, cardId, rating, reviewedAt: now })
          .onConflictDoNothing()
          .returning({ id: flashcardReview.id });
        if (recorded.length === 0) return toFlashcard(card);
        const schedule = nextSchedule(card, rating);
        const [updated] = await tx
          .update(flashcard)
          .set({
            ...schedule,
            dueAt: dueAfter(schedule, now),
            reviewCount: card.reviewCount + 1,
            missedCount: card.missedCount + (rating === "again" ? 1 : 0),
          })
          .where(eq(flashcard.id, cardId))
          .returning();
        return updated ? toFlashcard(updated) : null;
      });
    },

    async deleteCard(userId: string, id: string): Promise<boolean> {
      const rows = await db
        .delete(flashcard)
        .where(and(eq(flashcard.id, id), inArray(flashcard.setId, deckIds(userId))))
        .returning({ id: flashcard.id });
      return rows.length > 0;
    },
  };
}

export type FlashcardRepository = ReturnType<typeof createFlashcardRepository>;
