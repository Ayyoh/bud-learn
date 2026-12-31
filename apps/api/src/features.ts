import type { Feature, Platform } from "./core/feature.ts";
import { createBattlesFeature } from "./modules/battles/index.ts";
import { createDocumentsFeature } from "./modules/documents/index.ts";
import { createDrawingsFeature } from "./modules/drawings/index.ts";
import { createFlashcardsFeature } from "./modules/flashcards/index.ts";
import { createNotesFeature } from "./modules/notes/index.ts";
import { createOrderingFeature } from "./modules/ordering/index.ts";
import { createPicturesFeature } from "./modules/pictures/index.ts";
import { createPlannerFeature } from "./modules/planner/index.ts";
import { createProfileFeature } from "./modules/profile/index.ts";
import { createProgressFeature } from "./modules/progress/index.ts";
import { createQuizzesFeature } from "./modules/quizzes/index.ts";
import { createRewardsFeature } from "./modules/rewards/index.ts";
import { createShopFeature } from "./modules/shop/index.ts";
import { createShowcaseFeature } from "./modules/showcase/index.ts";
import { createStatisticsFeature } from "./modules/statistics/index.ts";
import { createStudyFeature } from "./modules/study/index.ts";
import { createSubjectsFeature } from "./modules/subjects/index.ts";
import { createTutorFeature } from "./modules/tutor/index.ts";

/**
 * Every feature, for both the API and the worker. A feature is given the platform and the features it builds on, so what
 * depends on what can be read here from top to bottom.
 */
export function createFeatures(platform: Platform): Feature[] {
  const profile = createProfileFeature(platform);
  const subjects = createSubjectsFeature(platform);
  const documents = createDocumentsFeature(platform);
  const drawings = createDrawingsFeature(platform);
  const notes = createNotesFeature(platform);
  const ordering = createOrderingFeature(platform);
  const statistics = createStatisticsFeature(platform);
  const rewards = createRewardsFeature(platform);
  const shop = createShopFeature(platform, { rewards });
  const pictures = createPicturesFeature(platform, { shop });
  const battles = createBattlesFeature(platform, { rewards, shop, pictures });

  const study = createStudyFeature(platform, { profile, subjects, documents });
  const quizzes = createQuizzesFeature(platform, { study, rewards });
  const flashcards = createFlashcardsFeature(platform, { study, rewards });
  const studyWriting: Feature = { processors: [study.createProcessor({ quiz: quizzes.writer, deck: flashcards.writer })] };

  const progress = createProgressFeature(platform, { quizzes, subjects });
  const showcase = createShowcaseFeature(platform, { rewards, shop, battles, pictures, progress, statistics });
  const planner = createPlannerFeature(platform, { progress, subjects, notes, rewards });
  const tutor = createTutorFeature(platform, { profile, subjects, documents, progress, planner });

  return [
    profile,
    subjects,
    documents,
    drawings,
    notes,
    ordering,
    statistics,
    rewards,
    shop,
    pictures,
    battles,
    quizzes,
    flashcards,
    studyWriting,
    progress,
    showcase,
    planner,
    tutor,
  ];
}
