import type { Platform } from "../../core/feature.ts";
import type { RewardsFeature } from "../rewards/index.ts";
import type { StudyFeature } from "../study/index.ts";
import { createGrader } from "./grading.ts";
import { copyQuestions, createQuizRepository } from "./repository.ts";
import { createQuizRoutes } from "./routes.ts";
import { createQuizService, type OnFinished } from "./service.ts";
import { createQuizWriter } from "./writer.ts";

export { verdictPoints } from "./grading.ts";
export type { QuizRepository } from "./repository.ts";
export { latestAnswersByTopic, missedConcepts, type RecordedAnswer } from "./weak-topics.ts";

export function createQuizzesFeature({ db, models }: Platform, { study, rewards }: { study: StudyFeature; rewards: RewardsFeature }) {
  const repository = createQuizRepository(db);
  const listeners: OnFinished[] = [];
  const service = createQuizService({
    quizzes: repository,
    study: study.service,
    rewards: rewards.service,
    grade: createGrader(models.summary),
    async onFinished(tx, result) {
      for (const listener of listeners) await listener(tx, result);
    },
  });
  return {
    repository,
    copyQuestions,
    /** Lets a feature that builds on quizzes take part in recording a result. */
    onFinished: (listener: OnFinished) => void listeners.push(listener),
    writer: createQuizWriter(models.author),
    routes: createQuizRoutes(service, repository, study.service),
  };
}

export type QuizzesFeature = ReturnType<typeof createQuizzesFeature>;
