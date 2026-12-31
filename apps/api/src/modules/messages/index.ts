import { PICTURE_MAX_BYTES } from "@budlearn/contracts";
import type { Feature, Platform } from "../../core/feature.ts";
import type { FriendsFeature } from "../friends/index.ts";
import type { GroupsFeature } from "../groups/index.ts";
import type { PeopleFeature } from "../people/index.ts";
import type { TutorFeature } from "../tutor/index.ts";
import { createMessageRepository } from "./repository.ts";
import { createMessageRoutes, createPictureMessageRoutes } from "./routes.ts";
import { createMessageService } from "./service.ts";
import { createSessionService } from "./sessions.ts";

export { inWords, type MessageService } from "./service.ts";

interface BuildsOn {
  people: PeopleFeature;
  friends: FriendsFeature;
  groups: GroupsFeature;
  tutor: TutorFeature;
}

/** Room for the form fields wrapped around the file. */
const MAX_UPLOAD_BYTES = PICTURE_MAX_BYTES + 64 * 1024;

/** Messages between two friends and in study groups, where Bud can be asked too. */
export function createMessagesFeature({ db, storage }: Platform, { people, friends, groups, tutor }: BuildsOn) {
  const messages = createMessageRepository(db);
  const service = createMessageService({
    db,
    messages,
    friends: friends.service,
    groups: groups.service,
    people: people.service,
    answerGroup: tutor.answerGroup,
    storage,
  });
  const sessions = createSessionService({ db, messages, chats: service, groups: groups.service });
  /** Mounted on its own, since only these take in more than an ordinary request. */
  const pictures: Feature = {
    routes: createPictureMessageRoutes(service),
    bodyLimit: { bytes: MAX_UPLOAD_BYTES, message: `Pictures can be up to ${PICTURE_MAX_BYTES / 1024 / 1024} MB.` },
  };
  return { service, routes: createMessageRoutes(service, sessions), pictures };
}

export type MessagesFeature = ReturnType<typeof createMessagesFeature>;
