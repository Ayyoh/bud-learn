import type { Platform } from "../../core/feature.ts";
import { createOrderingRepository } from "./repository.ts";
import { createOrderingRoutes } from "./routes.ts";

export const createOrderingFeature = ({ db }: Platform) => ({ routes: createOrderingRoutes(createOrderingRepository(db)) });
