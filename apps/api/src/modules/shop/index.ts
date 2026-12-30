import type { Platform } from "../../core/feature.ts";
import type { RewardsFeature } from "../rewards/index.ts";
import { createShopRepository } from "./repository.ts";
import { createShopRoutes } from "./routes.ts";
import { createShopService } from "./service.ts";

export type { ShopService } from "./service.ts";

/** What students buy with their coins, and what they wear of it. */
export function createShopFeature({ db }: Platform, { rewards }: { rewards: RewardsFeature }) {
  const service = createShopService({ db, shop: createShopRepository(db), rewards: rewards.service });
  return { service, routes: createShopRoutes(service) };
}

export type ShopFeature = ReturnType<typeof createShopFeature>;
