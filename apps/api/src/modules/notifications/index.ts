import type { Platform } from "../../core/feature.ts";
import type { PeopleFeature } from "../people/index.ts";
import { createNotificationRepository } from "./repository.ts";
import { createNotificationRoutes } from "./routes.ts";
import { createNotificationService } from "./service.ts";

export type { NotificationService } from "./service.ts";

/** News about what other students did. The feature it happens in adds it, inside the same transaction. */
export function createNotificationsFeature({ db }: Platform, { people }: { people: PeopleFeature }) {
  const service = createNotificationService(createNotificationRepository(db), people.service);
  return { service, routes: createNotificationRoutes(service) };
}

export type NotificationsFeature = ReturnType<typeof createNotificationsFeature>;
