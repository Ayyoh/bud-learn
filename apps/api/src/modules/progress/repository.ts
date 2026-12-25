import type { Progress } from "@budlearn/contracts";
import { and, count, desc, eq, gt, gte, isNotNull, sql } from "drizzle-orm";
import type { Database } from "../../infra/db/client.ts";
import {
  conversation,
  flashcard,
  flashcardReview,
  message,
  quizAnswer,
  quizAttempt,
  studySet,
  studyTask,
} from "../../infra/db/schema.ts";
import { isOftenMissed } from "../flashcards/repository.ts";
import type { ReviewedCards } from "./mastery.ts";

const MAX_MISSED_CARDS = 5;

export interface Activity {
  kind: "answers" | "reviews" | "messages";
  at: Date;
  count: number;
}

export function createProgressRepository(db: Database) {
  return {
    /** Everything the student did since a moment. Questions left blank in a quiz don't count. */
    async activitySince(userId: string, since: Date): Promise<Activity[]> {
      const [answers, reviews, messages] = await Promise.all([
        db
          .select({ at: quizAttempt.completedAt, count: count() })
          .from(quizAttempt)
          .innerJoin(quizAnswer, eq(quizAnswer.attemptId, quizAttempt.id))
          .where(and(eq(quizAttempt.userId, userId), gte(quizAttempt.completedAt, since), sql`${quizAnswer.response} <> ''`))
          .groupBy(quizAttempt.id),
        db
          .select({ at: flashcardReview.reviewedAt })
          .from(flashcardReview)
          .innerJoin(flashcard, eq(flashcard.id, flashcardReview.cardId))
          .innerJoin(studySet, eq(studySet.id, flashcard.setId))
          .where(and(eq(studySet.userId, userId), gte(flashcardReview.reviewedAt, since))),
        db
          .select({ at: message.createdAt })
          .from(message)
          .innerJoin(conversation, eq(conversation.id, message.conversationId))
          .where(and(eq(conversation.userId, userId), eq(message.role, "user"), gte(message.createdAt, since))),
      ]);
      return [
        ...answers.map((row) => ({ ...row, kind: "answers" as const })),
        ...reviews.map((row) => ({ ...row, count: 1, kind: "reviews" as const })),
        ...messages.map((row) => ({ ...row, count: 1, kind: "messages" as const })),
      ];
    },

    async reviewedCards(userId: string): Promise<ReviewedCards[]> {
      const rows = await db
        .select({
          topicId: studySet.topicId,
          reviewed: count(),
          known: sql<number>`(count(*) filter (where ${flashcard.streak} > 0))::int`,
        })
        .from(flashcard)
        .innerJoin(studySet, eq(studySet.id, flashcard.setId))
        .where(and(eq(studySet.userId, userId), isNotNull(studySet.topicId), gt(flashcard.reviewCount, 0)))
        .groupBy(studySet.topicId);
      return rows.flatMap(({ topicId, ...row }) => (topicId ? [{ ...row, topicId }] : []));
    },

    async missedCards(userId: string): Promise<Progress["missedCards"]> {
      return db
        .select({
          id: flashcard.id,
          deckId: flashcard.setId,
          front: flashcard.front,
          missedCount: flashcard.missedCount,
          reviewCount: flashcard.reviewCount,
        })
        .from(flashcard)
        .innerJoin(studySet, eq(studySet.id, flashcard.setId))
        .where(and(eq(studySet.userId, userId), isOftenMissed))
        .orderBy(desc(flashcard.missedCount), flashcard.id)
        .limit(MAX_MISSED_CARDS);
    },

    async completedTasks(userId: string): Promise<number> {
      return db.$count(studyTask, and(eq(studyTask.userId, userId), isNotNull(studyTask.completedAt)));
    },
  };
}

export type ProgressRepository = ReturnType<typeof createProgressRepository>;
