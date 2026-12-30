import type { Platform } from "../../core/feature.ts";
import { createStatisticsRepository } from "./repository.ts";
import { createStatisticsRoutes } from "./routes.ts";

export function createStatisticsFeature({ db }: Platform) {
  const repository = createStatisticsRepository(db);
  return { repository, routes: createStatisticsRoutes(repository) };
}

export type StatisticsFeature = ReturnType<typeof createStatisticsFeature>;
