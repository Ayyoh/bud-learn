import type { Platform } from "../../core/feature.ts";
import { createProfileRepository } from "./repository.ts";
import { createProfileRoutes } from "./routes.ts";

export type { ProfileRepository } from "./repository.ts";

export function createProfileFeature({ db }: Platform) {
  const repository = createProfileRepository(db);
  return { repository, routes: createProfileRoutes(repository) };
}

export type ProfileFeature = ReturnType<typeof createProfileFeature>;
