import type { Platform } from "../../core/feature.ts";
import { createRewardRepository } from "./repository.ts";
import { createRewardRoutes } from "./routes.ts";
import { createRewardService } from "./service.ts";

export type { Earned } from "./repository.ts";
export type { RewardService } from "./service.ts";

/** Streaks, XP, coins, quests and achievements. Features that record studying call `service.award`. */
export function createRewardsFeature({ db }: Platform) {
  const service = createRewardService(db, createRewardRepository(db));
  return { service, routes: createRewardRoutes(service) };
}

export type RewardsFeature = ReturnType<typeof createRewardsFeature>;
