import type { Platform } from "../../core/feature.ts";
import type { BattlesFeature } from "../battles/index.ts";
import type { FriendsFeature } from "../friends/index.ts";
import type { GroupsFeature } from "../groups/index.ts";
import type { PeopleFeature } from "../people/index.ts";
import type { PicturesFeature } from "../pictures/index.ts";
import type { ProgressFeature } from "../progress/index.ts";
import type { RewardsFeature } from "../rewards/index.ts";
import type { ShopFeature } from "../shop/index.ts";
import type { StatisticsFeature } from "../statistics/index.ts";
import { createShowcaseRepository } from "./repository.ts";
import { createShowcaseRoutes } from "./routes.ts";
import { createShowcaseService } from "./service.ts";

interface BuildsOn {
  rewards: RewardsFeature;
  shop: ShopFeature;
  battles: BattlesFeature;
  pictures: PicturesFeature;
  progress: ProgressFeature;
  statistics: StatisticsFeature;
  people: PeopleFeature;
  friends: FriendsFeature;
  groups: GroupsFeature;
}

export type { ShowcaseService } from "./service.ts";

/** The profile a student shows to others. What the tutor knows about them is in `profile`. */
export function createShowcaseFeature({ db }: Platform, features: BuildsOn) {
  const { rewards, shop, battles, pictures, progress, statistics, people, friends, groups } = features;
  const service = createShowcaseService({
    showcases: createShowcaseRepository(db),
    rewards: rewards.service,
    shop: shop.service,
    battles: battles.service,
    pictures: pictures.service,
    progress: progress.service,
    statistics: statistics.repository,
    people: people.service,
    friends: friends.service,
    groups: groups.service,
  });
  return { service, routes: createShowcaseRoutes(service) };
}

export type ShowcaseFeature = ReturnType<typeof createShowcaseFeature>;
