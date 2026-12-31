import { type CreateGroup, type Group, GROUP_MEMBERS_MAX, GROUPS_MAX } from "@budlearn/contracts";
import { AppError, notFound } from "../../core/errors.ts";
import type { Database, Transaction } from "../../infra/db/client.ts";
import { lockStudent } from "../../infra/db/locks.ts";
import type { FileStorage } from "../../infra/storage/storage.ts";
import type { FriendService } from "../friends/index.ts";
import type { NotificationService } from "../notifications/index.ts";
import type { PeopleService } from "../people/index.ts";
import type { GroupRepository, Membership } from "./repository.ts";

interface GroupDependencies {
  db: Pick<Database, "transaction">;
  groups: GroupRepository;
  friends: FriendService;
  people: PeopleService;
  notifications: NotificationService;
  storage: FileStorage;
}

const gone = () => notFound("You aren't in this group.");

export function createGroupService({ db, groups, friends, people, notifications, storage }: GroupDependencies) {
  /** The student's place in a group. For everyone else the group doesn't exist. */
  async function membership(userId: string, groupId: string, tx?: Transaction): Promise<Membership> {
    const found = await groups.find(groupId, userId, tx);
    if (!found) throw gone();
    return found;
  }

  /** Friends, by username. */
  const friendsNamed = (userId: string, usernames: string[]) =>
    Promise.all([...new Set(usernames)].map((username) => friends.friend(userId, username)));

  /** Adds friends to a group that is locked or new, and tells them. */
  async function join(tx: Transaction, group: { id: string; name: string }, userId: string, joining: string[]): Promise<void> {
    for (const id of [...joining].sort()) await lockStudent(tx, id, "groups");
    const counts = await groups.counts(tx, joining);
    if (joining.some((id) => (counts.get(id) ?? 0) >= GROUPS_MAX)) {
      throw new AppError("conflict", `Someone is in ${GROUPS_MAX} groups already, which is as many as there can be.`);
    }
    await groups.add(tx, group.id, joining);
    for (const id of joining) {
      if (id !== userId) await notifications.add(tx, { userId: id, actorId: userId, kind: "group_added", detail: group.name });
    }
  }

  return {
    membership,
    ofStudent: groups.ofStudent,
    /** Whoever has been in it longest looks after it. */
    looksAfter: async (userId: string, groupId: string) => (await groups.members(groupId))[0]?.personId === userId,
    /** Everyone in a group, for features that build on it. Callers have checked that the student is in it. */
    members: groups.members,
    lock: groups.lock,

    async open(userId: string, groupId: string): Promise<Group> {
      const { name } = await membership(userId, groupId);
      const [rows, apart] = await Promise.all([groups.members(groupId), friends.apart(userId)]);
      const ownerId = rows[0]?.personId;
      const members = await people.withPeople(rows.filter(({ personId }) => !apart.has(personId)));
      return {
        id: groupId,
        name,
        isOwner: ownerId === userId,
        members: members.map(({ personId, person }) => ({ ...person, isMe: personId === userId, isOwner: personId === ownerId })),
      };
    },

    async create(userId: string, { name, usernames }: CreateGroup): Promise<string> {
      const invited = await friendsNamed(userId, usernames);
      return db.transaction(async (tx) => {
        const id = await groups.create(tx, name);
        await join(tx, { id, name }, userId, [userId, ...invited]);
        return id;
      });
    },

    /** Anyone in the group can add their own friends. */
    async add(userId: string, groupId: string, usernames: string[]): Promise<void> {
      const { name } = await membership(userId, groupId);
      const invited = await friendsNamed(userId, usernames);
      await db.transaction(async (tx) => {
        await groups.lock(tx, groupId);
        await membership(userId, groupId, tx);
        const present = new Set((await groups.members(groupId, tx)).map(({ personId }) => personId));
        const joining = invited.filter((id) => !present.has(id));
        if (present.size + joining.length > GROUP_MEMBERS_MAX) throw new AppError("conflict", `A group holds ${GROUP_MEMBERS_MAX} people.`);
        await join(tx, { id: groupId, name }, userId, joining);
      });
    },

    async rename(userId: string, groupId: string, name: string): Promise<void> {
      await membership(userId, groupId);
      if ((await groups.members(groupId))[0]?.personId !== userId) {
        throw new AppError("conflict", "Only whoever looks after the group can rename it.");
      }
      await groups.rename(groupId, name);
    },

    /** Leaves the group, or takes someone else out of it. A group nobody is left in is deleted. */
    async remove(userId: string, groupId: string, username: string): Promise<void> {
      const personId = await people.idOf(username);
      if (!personId) throw notFound();
      const leftOver = await db.transaction(async (tx) => {
        await groups.lock(tx, groupId);
        await membership(userId, groupId, tx);
        const members = await groups.members(groupId, tx);
        if (!members.some((member) => member.personId === personId)) return [];
        if (personId !== userId && members[0]?.personId !== userId) {
          throw new AppError("conflict", "Only whoever looks after the group can remove others.");
        }
        if (members.length === 1) return groups.delete(tx, groupId);
        await groups.remove(tx, groupId, personId);
        return [];
      });
      // Failing to delete one only wastes a little space.
      const results = await Promise.allSettled(leftOver.map((key) => storage.delete(key)));
      for (const result of results) if (result.status === "rejected") console.error("Couldn't delete a picture", result.reason);
    },

    read: groups.read,

    /** Whether the group's messages stay quiet for the student. */
    async mute(userId: string, groupId: string, muted: boolean): Promise<void> {
      await membership(userId, groupId);
      await groups.mute(groupId, userId, muted);
    },
  };
}

export type GroupService = ReturnType<typeof createGroupService>;
