import type { Platform } from "../../core/feature.ts";
import type { FlashcardsFeature } from "../flashcards/index.ts";
import type { FriendsFeature } from "../friends/index.ts";
import type { NotificationsFeature } from "../notifications/index.ts";
import type { PeopleFeature } from "../people/index.ts";
import type { QuizzesFeature } from "../quizzes/index.ts";
import type { StudyFeature } from "../study/index.ts";
import type { SubjectsFeature } from "../subjects/index.ts";
import { createSharingRepository } from "./repository.ts";
import { createSharingRoutes } from "./routes.ts";
import { createSharingService } from "./service.ts";

interface BuildsOn {
  people: PeopleFeature;
  notifications: NotificationsFeature;
  friends: FriendsFeature;
  subjects: SubjectsFeature;
  study: StudyFeature;
  quizzes: QuizzesFeature;
  flashcards: FlashcardsFeature;
}

/** Quizzes and decks that friends send each other. */
export function createSharingFeature({ db }: Platform, features: BuildsOn) {
  const service = createSharingService({
    db,
    shared: createSharingRepository(db),
    friends: features.friends.service,
    people: features.people.service,
    notifications: features.notifications.service,
    study: features.study.service,
    subjects: features.subjects.repository,
    copy: { quiz: features.quizzes.copyQuestions, deck: features.flashcards.copyCards },
  });
  return { routes: createSharingRoutes(service) };
}
