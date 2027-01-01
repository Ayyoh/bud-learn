import type { Feature, Platform } from "../../core/feature.ts";
import { createChangeRoutes } from "./routes.ts";

/** Tells open pages what changed, so they can load it again. */
export const createChangesFeature = ({ changes, streamMaxMs }: Platform): Feature => ({ routes: createChangeRoutes(changes, streamMaxMs) });
