import type { Platform } from "../../core/feature.ts";
import type { GroupsFeature } from "../groups/index.ts";
import type { RewardsFeature } from "../rewards/index.ts";
import type { ShowcaseFeature } from "../showcase/index.ts";
import { createGoalRepository } from "./repository.ts";
import { createGoalRoutes } from "./routes.ts";
import { createGoalService } from "./service.ts";

interface BuildsOn {
  groups: GroupsFeature;
  rewards: RewardsFeature;
  showcase: ShowcaseFeature;
}

/** XP a study group aims to earn together each week, and the coins for reaching it. */
export function createGoalsFeature({ db }: Platform, { groups, rewards, showcase }: BuildsOn) {
  const service = createGoalService({
    db,
    goals: createGoalRepository(db),
    groups: groups.service,
    rewards: rewards.service,
    showcases: showcase.service,
  });
  return { routes: createGoalRoutes(service) };
}
