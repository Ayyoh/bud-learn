import type { Platform } from "../../core/feature.ts";
import { createDrawingRepository } from "./repository.ts";
import { createDrawingRoutes } from "./routes.ts";

const MAX_DRAWING_BYTES = 5 * 1024 * 1024;

export const createDrawingsFeature = ({ db }: Platform) => ({
  routes: createDrawingRoutes(createDrawingRepository(db)),
  bodyLimit: { bytes: MAX_DRAWING_BYTES },
});
