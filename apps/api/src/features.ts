import type { Feature, Platform } from "./core/feature.ts";
import { createBattlesFeature } from "./modules/battles/index.ts";
import { createChangesFeature } from "./modules/changes/index.ts";
import { createDocumentsFeature } from "./modules/documents/index.ts";
import { createDrawingsFeature } from "./modules/drawings/index.ts";
import { createFlashcardsFeature } from "./modules/flashcards/index.ts";
import { createFriendsFeature } from "./modules/friends/index.ts";
import { createGoalsFeature } from "./modules/goals/index.ts";
import { createGroupsFeature } from "./modules/groups/index.ts";
import { createMessagesFeature } from "./modules/messages/index.ts";
import { createNotesFeature } from "./modules/notes/index.ts";
import { createNotificationsFeature } from "./modules/notifications/index.ts";
import { createOrderingFeature } from "./modules/ordering/index.ts";
import { createPeopleFeature } from "./modules/people/index.ts";
import { createPicturesFeature } from "./modules/pictures/index.ts";
import { createPlannerFeature } from "./modules/planner/index.ts";
import { createProfileFeature } from "./modules/profile/index.ts";
import { createProgressFeature } from "./modules/progress/index.ts";
import { createQuizzesFeature } from "./modules/quizzes/index.ts";
import { createReportsFeature } from "./modules/reports/index.ts";
import { createRewardsFeature } from "./modules/rewards/index.ts";
import { createSharingFeature } from "./modules/sharing/index.ts";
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
  const people = createPeopleFeature(platform);
  const notifications = createNotificationsFeature(platform, { people });
  const subjects = createSubjectsFeature(platform);
  const documents = createDocumentsFeature(platform, { notifications });
  const drawings = createDrawingsFeature(platform);
  const notes = createNotesFeature(platform);
  const ordering = createOrderingFeature(platform);
  const statistics = createStatisticsFeature(platform);
  const rewards = createRewardsFeature(platform, { notifications });
  const shop = createShopFeature(platform, { rewards });
  const pictures = createPicturesFeature(platform, { shop });
  const friends = createFriendsFeature(platform, { people, notifications });
  const groups = createGroupsFeature(platform, { people, friends, notifications });
  const battles = createBattlesFeature(platform, { rewards, shop, pictures, friends, people, notifications });

  const study = createStudyFeature(platform, { profile, subjects, documents, notifications });
  const quizzes = createQuizzesFeature(platform, { study, rewards });
  const flashcards = createFlashcardsFeature(platform, { study, rewards });
  const studyWriting: Feature = { processors: [study.createProcessor({ quiz: quizzes.writer, deck: flashcards.writer })] };

  const progress = createProgressFeature(platform, { quizzes, subjects });
  const showcase = createShowcaseFeature(platform, { rewards, shop, battles, pictures, progress, statistics, people, friends, groups });
  const goals = createGoalsFeature(platform, { groups, rewards, showcase });
  const planner = createPlannerFeature(platform, { progress, subjects, notes, rewards });
  const tutor = createTutorFeature(platform, { profile, subjects, documents, progress, planner });
  const messages = createMessagesFeature(platform, { people, friends, groups, tutor });
  const reports = createReportsFeature(platform, { messages, people });
  const sharing = createSharingFeature(platform, {
    people,
    notifications,
    friends,
    messages,
    subjects,
    study,
    quizzes,
    flashcards,
    rewards,
    tutor,
  });

  return [
    createChangesFeature(platform),
    profile,
    people,
    notifications,
    subjects,
    documents,
    drawings,
    notes,
    ordering,
    statistics,
    rewards,
    shop,
    pictures,
    friends,
    groups,
    goals,
    messages,
    messages.pictures,
    reports,
    battles,
    quizzes,
    flashcards,
    studyWriting,
    progress,
    showcase,
    planner,
    tutor,
    sharing,
  ];
}
