import type { Statistics } from "@budlearn/contracts";
import { and, asc, count, desc, eq, sql } from "drizzle-orm";
import type { Database } from "../../infra/db/client.ts";
import { conversation, document, flashcard, quizAttempt, studySet, subject, topic } from "../../infra/db/schema.ts";

const RECENT_RESULTS = 10;

const averageScore = sql<number | null>`round(avg(${quizAttempt.score}))::int`;

export function createStatisticsRepository(db: Database) {
  return {
    async find(userId: string): Promise<Statistics> {
      const [subjects, subjectScores, sets, attempts, recent, cards, documents, conversations] = await Promise.all([
        db
          .select({ id: subject.id, name: subject.name, topicCount: count(topic.id) })
          .from(subject)
          .leftJoin(topic, eq(topic.subjectId, subject.id))
          .where(eq(subject.userId, userId))
          .groupBy(subject.id)
          .orderBy(asc(subject.nameKey)),
        db
          .select({ subjectId: topic.subjectId, averageScore })
          .from(quizAttempt)
          .innerJoin(studySet, eq(studySet.id, quizAttempt.setId))
          .innerJoin(topic, eq(topic.id, studySet.topicId))
          .where(eq(quizAttempt.userId, userId))
          .groupBy(topic.subjectId),
        db
          .select({ kind: studySet.kind, total: count() })
          .from(studySet)
          .where(and(eq(studySet.userId, userId), eq(studySet.status, "ready")))
          .groupBy(studySet.kind),
        db
          .select({ total: count(), averageScore, bestScore: sql<number | null>`max(${quizAttempt.score})` })
          .from(quizAttempt)
          .where(eq(quizAttempt.userId, userId)),
        db
          .select({
            attemptId: quizAttempt.id,
            title: studySet.title,
            score: quizAttempt.score,
            completedAt: quizAttempt.completedAt,
          })
          .from(quizAttempt)
          .innerJoin(studySet, eq(studySet.id, quizAttempt.setId))
          .where(eq(quizAttempt.userId, userId))
          .orderBy(desc(quizAttempt.completedAt))
          .limit(RECENT_RESULTS),
        db
          .select({
            total: count(),
            reviews: sql<number>`coalesce(sum(${flashcard.reviewCount}), 0)::int`,
            missed: sql<number>`coalesce(sum(${flashcard.missedCount}), 0)::int`,
            // Forgetting a card sets its streak back to zero.
            known: sql<number>`(count(*) filter (where ${flashcard.streak} > 0))::int`,
          })
          .from(flashcard)
          .innerJoin(studySet, eq(studySet.id, flashcard.setId))
          .where(eq(studySet.userId, userId)),
        db
          .select({ total: count() })
          .from(document)
          .where(and(eq(document.userId, userId), eq(document.status, "ready"))),
        db.select({ total: count() }).from(conversation).where(eq(conversation.userId, userId)),
      ]);
      const scoreOf = new Map(subjectScores.map((row) => [row.subjectId, row.averageScore]));
      const setCount = (kind: "quiz" | "deck") => sets.find((row) => row.kind === kind)?.total ?? 0;
      const { total: cardCount = 0, reviews = 0, missed = 0, known = 0 } = cards[0] ?? {};
      return {
        subjects: subjects.map((row) => ({ ...row, averageScore: scoreOf.get(row.id) ?? null })),
        quizzes: {
          count: setCount("quiz"),
          attemptCount: attempts[0]?.total ?? 0,
          averageScore: attempts[0]?.averageScore ?? null,
          bestScore: attempts[0]?.bestScore ?? null,
          recent: recent.map((row) => ({ ...row, completedAt: row.completedAt.toISOString() })),
        },
        flashcards: {
          deckCount: setCount("deck"),
          cardCount,
          reviewCount: reviews,
          rememberedPercent: reviews > 0 ? Math.round((1 - missed / reviews) * 100) : null,
          knownCount: known,
        },
        documentCount: documents[0]?.total ?? 0,
        conversationCount: conversations[0]?.total ?? 0,
      };
    },
  };
}

export type StatisticsRepository = ReturnType<typeof createStatisticsRepository>;
