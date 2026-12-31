import type { AttemptDetail, Quiz, QuizDetail } from "@budlearn/contracts";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { Database, Transaction } from "../../infra/db/client.ts";
import { document, quizAnswer, quizAttempt, quizQuestion, studySet, subject, topic } from "../../infra/db/schema.ts";
import { setColumns, toStudySet } from "../study/index.ts";
import { toTopicRef } from "../subjects/index.ts";
import type { GradedAnswer } from "./grading.ts";
import type { RecordedAnswer } from "./weak-topics.ts";

/** Plenty to judge recent progress from. */
const RECENT_ANSWERS = 1000;

export type NewQuestion = Omit<typeof quizQuestion.$inferInsert, "setId" | "position">;

/** Part of saving the quiz itself, so there is never a quiz without its questions. */
export async function insertQuestions(tx: Transaction, setId: string, questions: NewQuestion[]): Promise<void> {
  await tx.insert(quizQuestion).values(questions.map((question, position) => ({ ...question, position, setId })));
}

/** Copies the questions of one quiz into another, without the passages they came from, which may be private. */
export async function copyQuestions(tx: Transaction, fromId: string, toId: string): Promise<void> {
  const { type, concept, prompt, options, answer, accepted, explanation } = quizQuestion;
  const questions = await tx
    .select({ type, concept, prompt, options, answer, accepted, explanation })
    .from(quizQuestion)
    .where(eq(quizQuestion.setId, fromId))
    .orderBy(asc(quizQuestion.position));
  await insertQuestions(tx, toId, questions);
}

export function createQuizRepository(db: Database) {
  const isQuiz = (userId: string, id?: string) =>
    and(eq(studySet.userId, userId), eq(studySet.kind, "quiz"), id ? eq(studySet.id, id) : undefined);

  async function select(userId: string, id?: string): Promise<Quiz[]> {
    const rows = await db
      .select({
        ...setColumns,
        difficulty: studySet.difficulty,
        questionCount: sql<number>`(select count(*) from ${quizQuestion} where ${quizQuestion.setId} = ${studySet.id})`.mapWith(Number),
        attemptCount: sql<number>`(select count(*) from ${quizAttempt} where ${quizAttempt.setId} = ${studySet.id})`.mapWith(Number),
        bestScore: sql<number | null>`(select max(${quizAttempt.score}) from ${quizAttempt} where ${quizAttempt.setId} = ${studySet.id})`,
      })
      .from(studySet)
      .leftJoin(topic, eq(topic.id, studySet.topicId))
      .leftJoin(subject, eq(subject.id, topic.subjectId))
      .leftJoin(document, eq(document.id, studySet.documentId))
      .where(isQuiz(userId, id))
      .orderBy(sql`${studySet.listPosition} nulls first`, desc(studySet.createdAt));
    return rows.map(({ difficulty, questionCount, attemptCount, bestScore, ...row }) => ({
      ...toStudySet(row),
      difficulty: difficulty ?? "medium",
      questionCount,
      attemptCount,
      bestScore,
    }));
  }

  return {
    list: (userId: string) => select(userId),

    async find(userId: string, id: string): Promise<QuizDetail | null> {
      const [quiz] = await select(userId, id);
      if (!quiz) return null;
      const [questions, attempts] = await Promise.all([
        db
          .select({ id: quizQuestion.id, type: quizQuestion.type, prompt: quizQuestion.prompt, options: quizQuestion.options })
          .from(quizQuestion)
          .where(eq(quizQuestion.setId, id))
          .orderBy(asc(quizQuestion.position)),
        db
          .select({ id: quizAttempt.id, score: quizAttempt.score, completedAt: quizAttempt.completedAt })
          .from(quizAttempt)
          .where(eq(quizAttempt.setId, id))
          .orderBy(desc(quizAttempt.completedAt)),
      ]);
      return {
        ...quiz,
        questions,
        attempts: attempts.map((attempt) => ({ ...attempt, completedAt: attempt.completedAt.toISOString() })),
      };
    },

    /** The questions with their answers, for grading. Empty when the student has no such quiz ready. */
    async answerKey(userId: string, id: string) {
      return db
        .select({
          id: quizQuestion.id,
          type: quizQuestion.type,
          prompt: quizQuestion.prompt,
          answer: quizQuestion.answer,
          accepted: quizQuestion.accepted,
        })
        .from(quizQuestion)
        .innerJoin(studySet, eq(studySet.id, quizQuestion.setId))
        .where(and(isQuiz(userId, id), eq(studySet.status, "ready")))
        .orderBy(asc(quizQuestion.position));
    },

    /** Saving the same attempt again changes nothing. `onSaved` is part of saving it, so both happen or neither does. */
    async saveAttempt(
      userId: string,
      attempt: { id: string; quizId: string; score: number; answers: GradedAnswer[] },
      onSaved: (tx: Transaction) => Promise<void>,
    ): Promise<void> {
      const { id, quizId, score, answers } = attempt;
      await db.transaction(async (tx) => {
        const rows = await tx
          .insert(quizAttempt)
          .values({ id, setId: quizId, userId, score })
          .onConflictDoNothing()
          .returning({ id: quizAttempt.id });
        if (rows.length === 0) return;
        await tx.insert(quizAnswer).values(answers.map((answer) => ({ ...answer, attemptId: id })));
        await onSaved(tx);
      });
    },

    async findAttempt(userId: string, id: string): Promise<AttemptDetail | null> {
      const [attempt] = await db
        .select({
          score: quizAttempt.score,
          completedAt: quizAttempt.completedAt,
          quizId: studySet.id,
          title: studySet.title,
          own: setColumns.own,
          documentId: studySet.documentId,
          topicId: topic.id,
          topicName: topic.name,
          subjectName: subject.name,
        })
        .from(quizAttempt)
        .innerJoin(studySet, eq(studySet.id, quizAttempt.setId))
        .leftJoin(topic, eq(topic.id, studySet.topicId))
        .leftJoin(subject, eq(subject.id, topic.subjectId))
        .where(and(eq(quizAttempt.id, id), eq(quizAttempt.userId, userId)));
      if (!attempt) return null;
      const answers = await db
        .select({
          id: quizQuestion.id,
          type: quizQuestion.type,
          prompt: quizQuestion.prompt,
          options: quizQuestion.options,
          concept: quizQuestion.concept,
          response: quizAnswer.response,
          verdict: quizAnswer.verdict,
          correctAnswer: quizQuestion.answer,
          explanation: quizQuestion.explanation,
          feedback: quizAnswer.feedback,
          origin: quizQuestion.origin,
        })
        .from(quizAnswer)
        .innerJoin(quizQuestion, eq(quizQuestion.id, quizAnswer.questionId))
        .where(eq(quizAnswer.attemptId, id))
        .orderBy(asc(quizQuestion.position));
      return {
        id,
        score: attempt.score,
        completedAt: attempt.completedAt.toISOString(),
        quiz: { id: attempt.quizId, title: attempt.title, own: attempt.own, documentId: attempt.documentId },
        topic: toTopicRef(attempt),
        answers,
      };
    },

    /** Answers to questions that belong to a topic, newest first. */
    async recentAnswers(userId: string): Promise<RecordedAnswer[]> {
      const rows = await db
        .select({
          topicId: topic.id,
          topicName: topic.name,
          subjectName: subject.name,
          questionId: quizQuestion.id,
          concept: quizQuestion.concept,
          verdict: quizAnswer.verdict,
        })
        .from(quizAnswer)
        .innerJoin(quizAttempt, eq(quizAttempt.id, quizAnswer.attemptId))
        .innerJoin(quizQuestion, eq(quizQuestion.id, quizAnswer.questionId))
        .innerJoin(studySet, eq(studySet.id, quizQuestion.setId))
        .innerJoin(topic, eq(topic.id, studySet.topicId))
        .innerJoin(subject, eq(subject.id, topic.subjectId))
        .where(eq(quizAttempt.userId, userId))
        .orderBy(desc(quizAttempt.completedAt), asc(quizQuestion.position))
        .limit(RECENT_ANSWERS);
      return rows.map(({ topicId, topicName, subjectName, ...answer }) => ({
        ...answer,
        topic: { id: topicId, name: topicName, subjectName },
      }));
    },
  };
}

export type QuizRepository = ReturnType<typeof createQuizRepository>;
