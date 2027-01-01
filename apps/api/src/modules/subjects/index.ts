import type { Platform } from "../../core/feature.ts";
import { createSubjectRepository } from "./repository.ts";
import { createSubjectRoutes } from "./routes.ts";

export type { SubjectRepository } from "./repository.ts";
export { toTopicRef } from "./topic-ref.ts";

export function createSubjectsFeature({ db }: Platform) {
  const repository = createSubjectRepository(db);
  return { repository, routes: createSubjectRoutes(repository) };
}

export type SubjectsFeature = ReturnType<typeof createSubjectsFeature>;
