import {
  type CardInput,
  type Deck,
  type DeckDetail,
  DECK_MAX_CARDS,
  dueAfter,
  type Flashcard,
  nextSchedule,
  type Review,
} from "@budlearn/contracts";
import { and, asc, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import type { Database, Transaction } from "../../infra/db/client.ts";
import { document, flashcard, flashcardReview, studySet, subject, topic } from "../../infra/db/schema.ts";
import { setColumns, toStudySet } from "../study/index.ts";

/** One sitting across every deck. Anything left stays due. */
const CARDS_PER_SESSION = 30;
/** Missed at least twice, and in at least a quarter of reviews, so a card that has since been learned drops off. */
const OFTEN_MISSED = { times: 2, share: 0.25 };

/** The same rule as `oftenMissed`, for use in a query. */
export const isOftenMissed = and(
  gte(flashcard.missedCount, OFTEN_MISSED.times),
  sql`${flashcard.missedCount} >= ${flashcard.reviewCount} * ${OFTEN_MISSED.share}::float`,
);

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

export type NewCard = Omit<typeof flashcard.$inferInsert, "setId" | "position">;

/** Part of saving the deck itself, so there is never a deck without its cards. */
export async function insertCards(tx: Transaction, setId: string, cards: NewCard[]): Promise<void> {
  await tx.insert(flashcard).values(cards.map((card, position) => ({ ...card, position, setId })));
}

/** Copies the cards of one deck into another as new ones, without the passages they came from, which may be private. */
export async function copyCards(tx: Transaction, fromId: string, toId: string): Promise<void> {
  const { front, back, difficulty } = flashcard;
  const cards = await tx.select({ front, back, difficulty }).from(flashcard).where(eq(flashcard.setId, fromId)).orderBy(asc(flashcard.position));
  // Every card of a deck can be deleted.
  if (cards.length > 0) await insertCards(tx, toId, cards);
}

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
      .orderBy(sql`${studySet.listPosition} nulls first`, desc(studySet.createdAt));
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

    /** The cards most worth reviewing now from every deck, longest overdue first. */
    async due(userId: string): Promise<Flashcard[]> {
      const cards = await db
        .select()
        .from(flashcard)
        .where(and(inArray(flashcard.setId, deckIds(userId)), lte(flashcard.dueAt, sql`now()`)))
        .orderBy(asc(flashcard.dueAt), asc(flashcard.setId), asc(flashcard.position))
        .limit(CARDS_PER_SESSION);
      return cards.map(toFlashcard);
    },

    /**
     * Records the rating and works out when the card is worth seeing again. Sending the same review again changes nothing.
     * Remembering a card that isn't due yet is extra practice: it counts, but says little about long-term memory, so
     * going over a deck many times in one day doesn't push its cards months away. `onRecorded` is part of saving the review.
     */
    async review(
      userId: string,
      cardId: string,
      { id, rating }: Omit<Review, "timeZone">,
      onRecorded: (tx: Transaction) => Promise<void>,
      now = new Date(),
    ): Promise<Flashcard | null> {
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
        const extraPractice = rating !== "again" && card.intervalDays > 0 && card.dueAt > now;
        const schedule = nextSchedule(card, rating);
        const [updated] = await tx
          .update(flashcard)
          .set({
            ...(!extraPractice && { ...schedule, dueAt: dueAfter(schedule, now) }),
            reviewCount: card.reviewCount + 1,
            missedCount: card.missedCount + (rating === "again" ? 1 : 0),
          })
          .where(eq(flashcard.id, cardId))
          .returning();
        if (!updated) return null;
        await onRecorded(tx);
        return toFlashcard(updated);
      });
    },

    /** Adds a card at the end of a finished deck. */
    async addCard(userId: string, deckId: string, card: CardInput): Promise<Flashcard | "no-deck" | "full"> {
      return db.transaction(async (tx) => {
        // Locked, so two cards added at once can't take the same place.
        const [deck] = await tx
          .select({ id: studySet.id })
          .from(studySet)
          .where(and(isDeck(userId, deckId), eq(studySet.status, "ready")))
          .for("update");
        if (!deck) return "no-deck";
        const [existing] = await tx
          .select({
            total: sql<number>`count(*)`.mapWith(Number),
            next: sql<number>`coalesce(max(${flashcard.position}) + 1, 0)`.mapWith(Number),
          })
          .from(flashcard)
          .where(eq(flashcard.setId, deckId));
        if (existing && existing.total >= DECK_MAX_CARDS) return "full";
        const [added] = await tx
          .insert(flashcard)
          .values({ ...card, setId: deckId, position: existing?.next ?? 0 })
          .returning();
        if (!added) throw new Error("The card could not be saved.");
        return toFlashcard(added);
      });
    },

    async editCard(userId: string, id: string, card: CardInput): Promise<Flashcard | null> {
      const [updated] = await db
        .update(flashcard)
        .set(card)
        .where(and(eq(flashcard.id, id), inArray(flashcard.setId, deckIds(userId))))
        .returning();
      return updated ? toFlashcard(updated) : null;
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
