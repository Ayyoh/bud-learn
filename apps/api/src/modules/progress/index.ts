import type { Platform } from "../../core/feature.ts";
import type { QuizzesFeature } from "../quizzes/index.ts";
import type { SubjectsFeature } from "../subjects/index.ts";
import { createProgressRepository } from "./repository.ts";
import { createProgressRoutes } from "./routes.ts";
import { createProgressService } from "./service.ts";

export type { ProgressService } from "./service.ts";

interface BuildsOn {
  quizzes: QuizzesFeature;
  subjects: SubjectsFeature;
}

export function createProgressFeature({ db }: Platform, { quizzes, subjects }: BuildsOn) {
  const service = createProgressService({
    progress: createProgressRepository(db),
    quizzes: quizzes.repository,
    subjects: subjects.repository,
  });
  return { service, routes: createProgressRoutes(service) };
}

export type ProgressFeature = ReturnType<typeof createProgressFeature>;
