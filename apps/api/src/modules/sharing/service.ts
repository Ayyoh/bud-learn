import type { SetKind, SharedSet, ShareSet } from "@budlearn/contracts";
import { notFound } from "../../core/errors.ts";
import type { Database, Transaction } from "../../infra/db/client.ts";
import type { FriendService } from "../friends/index.ts";
import type { NotificationService } from "../notifications/index.ts";
import type { PeopleService } from "../people/index.ts";
import type { StudyService } from "../study/index.ts";
import type { SubjectRepository } from "../subjects/index.ts";
import type { SharingRepository } from "./repository.ts";

/** Copies what is inside a quiz or deck into another one. */
type CopyContents = (tx: Transaction, fromId: string, toId: string) => Promise<void>;

interface SharingDependencies {
  db: Pick<Database, "transaction">;
  shared: SharingRepository;
  friends: FriendService;
  people: PeopleService;
  notifications: NotificationService;
  study: StudyService;
  subjects: SubjectRepository;
  copy: Record<SetKind, CopyContents>;
}

const gone = () => notFound("This isn't shared with you anymore.");

export function createSharingService({ db, shared, friends, people, notifications, study, subjects, copy }: SharingDependencies) {
  return {
    /** What friends sent. Nothing from people who are no longer friends. */
    async list(userId: string): Promise<SharedSet[]> {
      const friendIds = await friends.friendIds(userId);
      const rows = await people.withPeople((await shared.list(userId)).filter(({ personId }) => friendIds.has(personId)));
      return rows.map(({ id, kind, title, size, person, createdAt }) => ({
        id,
        kind,
        title,
        size,
        from: person,
        sharedAt: createdAt.toISOString(),
      }));
    },

    async share(userId: string, { kind, setId, username }: ShareSet): Promise<void> {
      const title = await shared.titleOf(userId, kind, setId);
      if (!title) throw notFound();
      const friendId = await friends.friend(userId, username);
      await db.transaction(async (tx) => {
        if (await shared.add(tx, { userId: friendId, fromId: userId, setId })) {
          await notifications.add(tx, { userId: friendId, actorId: userId, kind: "set_shared", detail: title });
        }
      });
    },

    /** Gives the student a copy of their own, filed under the same subject and topic. Their results stay theirs. */
    async add(userId: string, id: string): Promise<{ kind: SetKind; id: string }> {
      const found = await shared.find(userId, id);
      if (!found || !(await friends.friendIds(userId)).has(found.fromId)) throw gone();
      const { set, topicName, subjectName, fromId } = found;
      const from = (await people.find([fromId])).get(fromId);
      if (!from) throw gone();
      const topicId = subjectName && topicName ? await subjects.findOrCreateTopic(userId, subjectName, topicName) : null;
      const copied = await study.addCopy(userId, set, { topicId, from: from.name }, async (tx, copyId) => {
        // Taken off the list in the same step, so pressing twice can't add it twice.
        if (!(await shared.remove(userId, id, tx))) throw gone();
        await copy[set.kind](tx, set.id, copyId);
      });
      return { kind: set.kind, id: copied.id };
    },

    async dismiss(userId: string, id: string): Promise<void> {
      if (!(await shared.remove(userId, id))) throw gone();
    },
  };
}

export type SharingService = ReturnType<typeof createSharingService>;
