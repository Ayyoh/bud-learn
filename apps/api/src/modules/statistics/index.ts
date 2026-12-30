import type { Platform } from "../../core/feature.ts";
import { createStatisticsRepository } from "./repository.ts";
import { createStatisticsRoutes } from "./routes.ts";

export const createStatisticsFeature = ({ db }: Platform) => ({ routes: createStatisticsRoutes(createStatisticsRepository(db)) });
