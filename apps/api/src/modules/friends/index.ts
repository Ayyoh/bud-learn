import type { Platform } from "../../core/feature.ts";
import type { NotificationsFeature } from "../notifications/index.ts";
import type { PeopleFeature } from "../people/index.ts";
import { createFriendRepository } from "./repository.ts";
import { createFriendRoutes } from "./routes.ts";
import { createFriendService } from "./service.ts";

export type { FriendService } from "./service.ts";

interface BuildsOn {
  people: PeopleFeature;
  notifications: NotificationsFeature;
}

/** Friend requests, friends and blocking. */
export function createFriendsFeature({ db }: Platform, { people, notifications }: BuildsOn) {
  const service = createFriendService({
    db,
    friends: createFriendRepository(db),
    people: people.service,
    notifications: notifications.service,
  });
  return { service, routes: createFriendRoutes(service) };
}

export type FriendsFeature = ReturnType<typeof createFriendsFeature>;
