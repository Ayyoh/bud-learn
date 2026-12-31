import type { Platform } from "../../core/feature.ts";
import type { FriendsFeature } from "../friends/index.ts";
import type { NotificationsFeature } from "../notifications/index.ts";
import type { PeopleFeature } from "../people/index.ts";
import { createGroupRepository } from "./repository.ts";
import { createGroupRoutes } from "./routes.ts";
import { createGroupService } from "./service.ts";

export type { GroupService } from "./service.ts";

interface BuildsOn {
  people: PeopleFeature;
  friends: FriendsFeature;
  notifications: NotificationsFeature;
}

/** Study groups and who is in them. What is written there is in `messages`, and their ranking in `showcase`. */
export function createGroupsFeature({ db, storage }: Platform, { people, friends, notifications }: BuildsOn) {
  const service = createGroupService({
    db,
    groups: createGroupRepository(db),
    friends: friends.service,
    people: people.service,
    notifications: notifications.service,
    storage,
  });
  return { service, routes: createGroupRoutes(service) };
}

export type GroupsFeature = ReturnType<typeof createGroupsFeature>;
