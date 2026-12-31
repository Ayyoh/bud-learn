import { type Friends, MAX_FRIENDS, type Person, type Relation, SEARCH_MAX } from "@budlearn/contracts";
import { AppError, notFound } from "../../core/errors.ts";
import type { Database, Transaction } from "../../infra/db/client.ts";
import { lockStudent } from "../../infra/db/locks.ts";
import type { NotificationService } from "../notifications/index.ts";
import type { PeopleService } from "../people/index.ts";
import type { FriendRepository } from "./repository.ts";

interface FriendDependencies {
  db: Pick<Database, "transaction">;
  friends: FriendRepository;
  people: PeopleService;
  notifications: NotificationService;
}

const nobody = () => notFound("Nobody has this username. Check the spelling.");

export function createFriendService({ db, friends, people, notifications }: FriendDependencies) {
  async function relation(userId: string, otherId: string): Promise<Relation> {
    if (userId === otherId) return "self";
    if (await friends.hasBlocked(userId, otherId)) return "blocked";
    const row = await friends.find(userId, otherId);
    if (!row) return "none";
    return row.acceptedAt ? "friends" : row.userId === userId ? "sent" : "received";
  }

  /** Whom a username belongs to. Someone who blocked the student doesn't exist for them. */
  async function find(userId: string, username: string): Promise<string> {
    const id = await people.idOf(username);
    if (!id || (await friends.hasBlocked(id, userId))) throw nobody();
    return id;
  }

  /** Changes something between two students, who take turns so that both asking at once makes them friends. */
  async function change(userId: string, username: string, work: (tx: Transaction, otherId: string) => Promise<void>): Promise<void> {
    const otherId = await find(userId, username);
    if (otherId === userId) throw new AppError("bad_request", "This is your own username.");
    await db.transaction(async (tx) => {
      for (const id of [userId, otherId].sort()) await lockStudent(tx, id, "friends");
      await work(tx, otherId);
    });
  }

  /** Ends whatever is between them, and what they were told about each other. */
  async function part(tx: Transaction, userId: string, otherId: string): Promise<void> {
    await friends.remove(tx, userId, otherId);
    await notifications.remove(tx, userId, otherId);
    await notifications.remove(tx, otherId, userId);
  }

  return {
    relation,
    find,
    /** Everyone the student blocked or was blocked by. */
    apart: friends.apart,

    async friendIds(userId: string): Promise<Set<string>> {
      return new Set((await friends.list(userId)).filter(({ accepted }) => accepted).map(({ personId }) => personId));
    },

    areFriends: async (one: string, other: string, tx: Transaction) => Boolean((await friends.find(one, other, tx))?.acceptedAt),

    /** The id of a friend, for what only friends may do. */
    async friend(userId: string, username: string): Promise<string> {
      const id = await find(userId, username);
      if ((await relation(userId, id)) !== "friends") throw new AppError("conflict", "You can only do this with friends.");
      return id;
    },

    async list(userId: string): Promise<Friends> {
      const [own, rows, blockedIds] = await Promise.all([people.own(userId), friends.list(userId), friends.blocked(userId)]);
      const [everyone, blocked, online] = await Promise.all([
        people.withPeople(rows),
        people.withPeople(blockedIds.map((personId) => ({ personId }))),
        people.online(rows.filter(({ accepted }) => accepted).map(({ personId }) => personId)),
      ]);
      const those = (which: (row: (typeof everyone)[number]) => boolean) => everyone.filter(which).map(({ person }) => person);
      return {
        username: own.username,
        listed: own.listed,
        showOnline: own.showOnline,
        friends: everyone
          .filter(({ accepted }) => accepted)
          .map(({ person, personId }) => ({ ...person, online: online.has(personId) }))
          .sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name)),
        received: those(({ accepted, asked }) => !accepted && !asked),
        sent: those(({ accepted, asked }) => !accepted && asked),
        blocked: blocked.map(({ person }) => person),
      };
    },

    /**
     * People to get to know: a random few, or those closest to a search. Neither shows anyone with a block between them, and
     * the random ones are people the student has nothing to do with yet.
     */
    async discover(userId: string, search: string): Promise<Person[]> {
      const text = search.trim().replace(/^@/, "").toLowerCase().slice(0, SEARCH_MAX);
      const leaveOut = new Set([userId, ...(await friends.apart(userId))]);
      if (!text) for (const { personId } of await friends.list(userId)) leaveOut.add(personId);
      return people.discover(text, [...leaveOut]);
    },

    /** Asks someone to be friends, or says yes if they asked first. Doing it again changes nothing. */
    async befriend(userId: string, username: string): Promise<void> {
      await change(userId, username, async (tx, otherId) => {
        if (await friends.hasBlocked(otherId, userId, tx)) throw nobody();
        if (await friends.hasBlocked(userId, otherId, tx)) throw new AppError("conflict", "You blocked them. Unblock them first.");
        const row = await friends.find(userId, otherId, tx);
        if (row?.acceptedAt || row?.userId === userId) return;
        if (row) {
          await friends.accept(tx, userId, otherId);
          await notifications.remove(tx, userId, otherId, "friend_request");
          await notifications.add(tx, { userId: otherId, actorId: userId, kind: "friend_accepted" });
          return;
        }
        if ((await friends.count(userId, tx)) >= MAX_FRIENDS) {
          throw new AppError("conflict", `You can have ${MAX_FRIENDS} friends and requests. Remove one first.`);
        }
        if ((await friends.count(otherId, tx)) >= MAX_FRIENDS) throw new AppError("conflict", "They can't take more requests right now.");
        await friends.ask(tx, userId, otherId);
        await notifications.add(tx, { userId: otherId, actorId: userId, kind: "friend_request" });
      });
    },

    /** Takes back or declines a request, or ends a friendship. The other one isn't told. */
    unfriend: (userId: string, username: string) => change(userId, username, (tx, otherId) => part(tx, userId, otherId)),

    block: (userId: string, username: string) =>
      change(userId, username, async (tx, otherId) => {
        await part(tx, userId, otherId);
        await friends.block(tx, userId, otherId);
      }),

    /** Works even when they blocked the student too. */
    async unblock(userId: string, username: string): Promise<void> {
      const id = await people.idOf(username);
      if (!id) throw nobody();
      await friends.unblock(userId, id);
    },
  };
}

export type FriendService = ReturnType<typeof createFriendService>;
