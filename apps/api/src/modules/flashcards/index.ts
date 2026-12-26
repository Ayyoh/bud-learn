import type { Platform } from "../../core/feature.ts";
import type { StudyFeature } from "../study/index.ts";
import { createFlashcardRepository } from "./repository.ts";
import { createFlashcardRoutes } from "./routes.ts";
import { createFlashcardService } from "./service.ts";
import { createDeckWriter } from "./writer.ts";

export { isOftenMissed } from "./repository.ts";

export function createFlashcardsFeature({ db, models }: Platform, { study }: { study: StudyFeature }) {
  const repository = createFlashcardRepository(db);
  const service = createFlashcardService({ flashcards: repository, study: study.service });
  return {
    writer: createDeckWriter(models.author),
    routes: createFlashcardRoutes(service, repository, study.repository),
  };
}
