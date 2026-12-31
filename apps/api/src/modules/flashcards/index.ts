import type { Platform } from "../../core/feature.ts";
import type { RewardsFeature } from "../rewards/index.ts";
import type { StudyFeature } from "../study/index.ts";
import { copyCards, createFlashcardRepository } from "./repository.ts";
import { createFlashcardRoutes } from "./routes.ts";
import { createFlashcardService } from "./service.ts";
import { createDeckWriter } from "./writer.ts";

export { isOftenMissed } from "./repository.ts";

interface BuildsOn {
  study: StudyFeature;
  rewards: RewardsFeature;
}

export function createFlashcardsFeature({ db, models }: Platform, { study, rewards }: BuildsOn) {
  const repository = createFlashcardRepository(db);
  const service = createFlashcardService({ flashcards: repository, study: study.service, rewards: rewards.service });
  return {
    copyCards,
    writer: createDeckWriter(models.author),
    routes: createFlashcardRoutes(service, repository, study.repository),
  };
}

export type FlashcardsFeature = ReturnType<typeof createFlashcardsFeature>;
