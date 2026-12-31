import type { Platform } from "../../core/feature.ts";
import type { FriendsFeature } from "../friends/index.ts";
import type { GroupsFeature } from "../groups/index.ts";
import type { PeopleFeature } from "../people/index.ts";
import { createMessageRepository } from "./repository.ts";
import { createMessageRoutes } from "./routes.ts";
import { createMessageService } from "./service.ts";

export type { MessageService } from "./service.ts";

interface BuildsOn {
  people: PeopleFeature;
  friends: FriendsFeature;
  groups: GroupsFeature;
}

/** Messages between two friends and in study groups. */
export function createMessagesFeature({ db }: Platform, { people, friends, groups }: BuildsOn) {
  const service = createMessageService({
    db,
    messages: createMessageRepository(db),
    friends: friends.service,
    groups: groups.service,
    people: people.service,
  });
  return { service, routes: createMessageRoutes(service) };
}

export type MessagesFeature = ReturnType<typeof createMessagesFeature>;
