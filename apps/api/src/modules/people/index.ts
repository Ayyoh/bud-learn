import type { Platform } from "../../core/feature.ts";
import { createPeopleRepository } from "./repository.ts";
import { createPeopleRoutes } from "./routes.ts";
import { createPeopleService } from "./service.ts";

export type { PeopleService } from "./service.ts";

/** Usernames, and what shows of a student wherever others see them in a list. */
export function createPeopleFeature({ db }: Pick<Platform, "db">) {
  const service = createPeopleService(createPeopleRepository(db));
  return { service, routes: createPeopleRoutes(service) };
}

export type PeopleFeature = ReturnType<typeof createPeopleFeature>;
