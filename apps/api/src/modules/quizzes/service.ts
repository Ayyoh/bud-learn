import type { AttemptDetail, CreateOwnQuiz, CreateQuiz, SubmitAttempt } from "@budlearn/contracts";
import { describeAiError } from "../../ai/errors.ts";
import { AppError, notFound } from "../../core/errors.ts";
import type { Transaction } from "../../infra/db/client.ts";
import type { RewardService } from "../rewards/index.ts";
import type { StudyService } from "../study/index.ts";
import { type GradedAnswer, type Grader, scorePercent } from "./grading.ts";
import { toStoredQuestion } from "./own.ts";
import { insertQuestions, type QuizRepository } from "./repository.ts";
import { earnedBy } from "./rewards.ts";
import { findWeakTopics } from "./weak-topics.ts";

/** What other features do when someone finishes a quiz, as part of recording it. */
export type OnFinished = (tx: Transaction, result: { userId: string; quizId: string; score: number }) => Promise<void>;

interface QuizDependencies {
  quizzes: QuizRepository;
  study: StudyService;
  rewards: RewardService;
  grade: Grader;
  onFinished: OnFinished;
}

export function createQuizService({ quizzes, study, rewards, grade, onFinished }: QuizDependencies) {
  return {
    create: (userId: string, { source, focus, count, difficulty, types }: CreateQuiz) =>
      study.create(userId, { kind: "quiz", source, focus, count, difficulty, questionTypes: [...new Set(types)] }),

    createOwn: (userId: string, { title, topicId, difficulty, questions }: CreateOwnQuiz) =>
      study.createOwn(userId, { kind: "quiz", title, topicId, difficulty, count: questions.length }, (tx, setId) =>
        insertQuestions(tx, setId, questions.map(toStoredQuestion)),
      ),

    /** Grades every question, unanswered ones as wrong, and records the attempt only if grading works. */
    async submit(userId: string, quizId: string, { id, answers, timeZone }: SubmitAttempt): Promise<AttemptDetail> {
      // Sent again, for example after the connection dropped: nothing to grade twice.
      const existing = await quizzes.findAttempt(userId, id);
      if (existing) {
        if (existing.quiz.id !== quizId) throw notFound();
        return existing;
      }

      const questions = await quizzes.answerKey(userId, quizId);
      if (questions.length === 0) throw notFound();
      let graded: GradedAnswer[];
      try {
        graded = await grade(questions, new Map(answers.map(({ questionId, response }) => [questionId, response])));
      } catch (error) {
        console.error("Grading a quiz failed:", error instanceof Error ? error.message : error);
        throw new AppError("internal_error", describeAiError(error, "Your written answers couldn't be checked. Try again."));
      }
      const score = scorePercent(graded.map(({ verdict }) => verdict));
      await quizzes.saveAttempt(userId, { id, quizId, score, answers: graded }, async (tx) => {
        await rewards.award(tx, userId, timeZone, earnedBy(quizId, score, graded));
        await onFinished(tx, { userId, quizId, score });
      });
      const attempt = await quizzes.findAttempt(userId, id);
      if (!attempt) throw notFound();
      return attempt;
    },

    weakTopics: async (userId: string) => findWeakTopics(await quizzes.recentAnswers(userId)),
  };
}

export type QuizService = ReturnType<typeof createQuizService>;
