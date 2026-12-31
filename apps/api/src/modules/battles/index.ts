import type { Platform } from "../../core/feature.ts";
import type { FriendsFeature } from "../friends/index.ts";
import type { NotificationsFeature } from "../notifications/index.ts";
import type { PeopleFeature } from "../people/index.ts";
import type { PicturesFeature } from "../pictures/index.ts";
import type { RewardsFeature } from "../rewards/index.ts";
import type { ShopFeature } from "../shop/index.ts";
import { createQuestionProcessor } from "./question-writer.ts";
import { createBattleRepository } from "./repository.ts";
import { createBattleRoutes } from "./routes.ts";
import { createBattleService } from "./service.ts";

export type { BattleService } from "./service.ts";

interface BuildsOn {
  rewards: RewardsFeature;
  shop: ShopFeature;
  pictures: PicturesFeature;
  friends: FriendsFeature;
  people: PeopleFeature;
  notifications: NotificationsFeature;
}

/** One-on-one quiz battles, matchmaking and MMR. */
export function createBattlesFeature({ db, models }: Platform, features: BuildsOn) {
  const { rewards, shop, pictures, friends, people, notifications } = features;
  const repository = createBattleRepository(db);
  const service = createBattleService({
    db,
    battles: repository,
    rewards: rewards.service,
    shop: shop.service,
    pictures: pictures.service,
    friends: friends.service,
    people: people.service,
    notifications: notifications.service,
  });
  return {
    service,
    routes: createBattleRoutes(service),
    processors: [createQuestionProcessor(repository, { author: models.author, checker: models.summary })],
  };
}

export type BattlesFeature = ReturnType<typeof createBattlesFeature>;
