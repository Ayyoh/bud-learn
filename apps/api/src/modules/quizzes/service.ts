import type { AttemptDetail, CreateOwnQuiz, CreateQuiz, SubmitAttempt } from "@budlearn/contracts";
import { describeAiError } from "../../ai/errors.ts";
import { quizQuestion } from "../../infra/db/schema.ts";
import type { StudyService } from "../study/service.ts";
import { type GradedAnswer, type Grader, scorePercent } from "./grading.ts";
import { toStoredQuestion } from "./own.ts";
import type { QuizRepository } from "./repository.ts";
import { findWeakTopics } from "./weak-topics.ts";

interface QuizDependencies {
  quizzes: QuizRepository;
  study: StudyService;
  grade: Grader;
}

export type SubmitResult = { attempt: AttemptDetail } | { problem: "not-found" } | { gradingError: string };

export function createQuizService({ quizzes, study, grade }: QuizDependencies) {
  return {
    create: (userId: string, { source, focus, count, difficulty, types }: CreateQuiz) =>
      study.create(userId, { kind: "quiz", source, focus, count, difficulty, questionTypes: [...new Set(types)] }),

    createOwn: (userId: string, { title, topicId, difficulty, questions }: CreateOwnQuiz) =>
      study.createOwn(userId, { kind: "quiz", title, topicId, difficulty, count: questions.length }, async (tx, setId) => {
        await tx
          .insert(quizQuestion)
          .values(questions.map((question, position) => ({ ...toStoredQuestion(question), position, setId })));
      }),

    /** Grades every question, unanswered ones as wrong, and records the attempt only if grading works. */
    async submit(userId: string, quizId: string, { id, answers }: SubmitAttempt): Promise<SubmitResult> {
      // Sent again, for example after the connection dropped: nothing to grade twice.
      const existing = await quizzes.findAttempt(userId, id);
      if (existing) return existing.quiz.id === quizId ? { attempt: existing } : { problem: "not-found" };

      const questions = await quizzes.answerKey(userId, quizId);
      if (questions.length === 0) return { problem: "not-found" };
      let graded: GradedAnswer[];
      try {
        graded = await grade(questions, new Map(answers.map(({ questionId, response }) => [questionId, response])));
      } catch (error) {
        console.error("Grading a quiz failed:", error instanceof Error ? error.message : error);
        return { gradingError: describeAiError(error, "Your written answers couldn't be checked. Try again.") };
      }
      const score = scorePercent(graded.map(({ verdict }) => verdict));
      await quizzes.saveAttempt(userId, { id, quizId, score, answers: graded });
      const attempt = await quizzes.findAttempt(userId, id);
      return attempt ? { attempt } : { problem: "not-found" };
    },

    weakTopics: async (userId: string) => findWeakTopics(await quizzes.recentAnswers(userId)),
  };
}

export type QuizService = ReturnType<typeof createQuizService>;
