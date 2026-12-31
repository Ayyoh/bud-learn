import type { Platform } from "../../core/feature.ts";
import type { FlashcardsFeature } from "../flashcards/index.ts";
import type { FriendsFeature } from "../friends/index.ts";
import type { MessagesFeature } from "../messages/index.ts";
import type { NotificationsFeature } from "../notifications/index.ts";
import type { PeopleFeature } from "../people/index.ts";
import type { QuizzesFeature } from "../quizzes/index.ts";
import type { RewardsFeature } from "../rewards/index.ts";
import type { StudyFeature } from "../study/index.ts";
import type { SubjectsFeature } from "../subjects/index.ts";
import type { TutorFeature } from "../tutor/index.ts";
import { createSharingRepository } from "./repository.ts";
import { createSharingRoutes } from "./routes.ts";
import { createSharingService } from "./service.ts";

interface BuildsOn {
  people: PeopleFeature;
  notifications: NotificationsFeature;
  friends: FriendsFeature;
  messages: MessagesFeature;
  subjects: SubjectsFeature;
  study: StudyFeature;
  quizzes: QuizzesFeature;
  flashcards: FlashcardsFeature;
  rewards: RewardsFeature;
  tutor: TutorFeature;
}

/** What students share in their chats: quizzes, decks, results, answers of the tutor and achievements. */
export function createSharingFeature({ db }: Platform, features: BuildsOn) {
  const service = createSharingService({
    db,
    shared: createSharingRepository(db),
    friends: features.friends.service,
    messages: features.messages.service,
    people: features.people.service,
    notifications: features.notifications.service,
    study: features.study.service,
    subjects: features.subjects.repository,
    rewards: features.rewards.service,
    findAttempt: features.quizzes.repository.findAttempt,
    findAnswer: features.tutor.findAnswer,
    copy: { quiz: features.quizzes.copyQuestions, deck: features.flashcards.copyCards },
  });
  features.quizzes.onFinished(features.messages.service.recordScore);
  return { routes: createSharingRoutes(service) };
}
