import { ASK_AGAIN_DAYS, type Friends, MAX_FRIENDS, PEOPLE_SHOWN, type Person, type Relation, SEARCH_MAX, type Suggestion } from "@budlearn/contracts";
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

const DAY = 24 * 60 * 60 * 1000;
/** Suggestions with friends in common are picked from this many, so that asking for others brings others. */
const MUTUAL_CONSIDERED = 5 * PEOPLE_SHOWN;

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

  /** Everyone who said no to this student too recently to be asked again. */
  const declined = (userId: string, tx?: Transaction) => friends.declinedSince(userId, new Date(Date.now() - ASK_AGAIN_DAYS * DAY), tx);

  /** Whether the student could send someone a request, as far as that is up to the other one. */
  const canAsk = async (userId: string, otherId: string, tx?: Transaction): Promise<boolean> =>
    (await people.own(otherId)).takesRequests && !(await declined(userId, tx)).has(otherId);

  /** Ends whatever is between them, and what they were told about each other. */
  async function part(tx: Transaction, userId: string, otherId: string): Promise<void> {
    await friends.remove(tx, userId, otherId);
    await notifications.remove(tx, userId, otherId);
    await notifications.remove(tx, otherId, userId);
  }

  return {
    relation,
    find,
    canAsk: (userId: string, otherId: string) => canAsk(userId, otherId),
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
        takesRequests: own.takesRequests,
        showSeen: own.showSeen,
        friends: everyone
          .filter(({ accepted }) => accepted)
          .map(({ person, personId }) => ({ ...person, online: online.has(personId) }))
          .sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name)),
        received: those(({ accepted, asked }) => !accepted && !asked),
        sent: those(({ accepted, asked }) => !accepted && asked),
        blocked: blocked.map(({ person }) => person),
      };
    },

    /** The people closest to a search, without anyone who has a block between them. */
    async search(userId: string, search: string): Promise<Person[]> {
      const text = search.trim().replace(/^@/, "").toLowerCase().slice(0, SEARCH_MAX);
      return text ? people.search(text, [userId, ...(await friends.apart(userId))]) : [];
    },

    /**
     * People the student has nothing to do with yet and could ask. First some with friends in common, those with the most of
     * them on top, and random ones for the places that are left. Those in `keep` who still fit come before anyone else, so a
     * list that is already on screen can be brought up to date without changing all of it.
     */
    async suggest(userId: string, keep: string[] = []): Promise<Suggestion[]> {
      const [apart, known, saidNo] = await Promise.all([friends.apart(userId), friends.list(userId), declined(userId)]);
      const leaveOut = [userId, ...apart, ...known.map(({ personId }) => personId), ...saidNo];
      const friendIds = known.filter(({ accepted }) => accepted).map(({ personId }) => personId);
      const wanted = keep.slice(0, 2 * PEOPLE_SHOWN);
      const keepIds = [...(await people.idsOf(wanted)).values()];
      const [mutual, keptMutual, stillFit] = await Promise.all([
        friends.mutual(friendIds, leaveOut, MUTUAL_CONSIDERED),
        friends.mutual(friendIds, leaveOut, keepIds.length, keepIds),
        keepIds.length > 0 ? people.random(leaveOut, keepIds.length, keepIds) : [],
      ]);
      const place = ({ person }: { person: Person }) => wanted.indexOf(person.username);
      const picked = stillFit.sort((a, b) => place(a) - place(b)).slice(0, PEOPLE_SHOWN);
      const pick = async (from?: string[]) => {
        const left = PEOPLE_SHOWN - picked.length;
        if (left > 0) picked.push(...(await people.random([...leaveOut, ...picked.map(({ id }) => id)], left, from)));
      };
      if (mutual.size > 0) await pick([...mutual.keys()]);
      await pick();
      return picked
        .map(({ id, person }) => ({ ...person, mutual: keptMutual.get(id) ?? mutual.get(id) ?? 0 }))
        .sort((a, b) => b.mutual - a.mutual);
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
        // Says the same in both cases, so it doesn't give away that they said no.
        if (!(await canAsk(userId, otherId, tx))) throw new AppError("conflict", "You can't send them a friend request right now.");
        if ((await friends.count(userId, tx)) >= MAX_FRIENDS) {
          throw new AppError("conflict", `You can have ${MAX_FRIENDS} friends and requests. Remove one first.`);
        }
        if ((await friends.count(otherId, tx)) >= MAX_FRIENDS) throw new AppError("conflict", "They can't take more requests right now.");
        await friends.ask(tx, userId, otherId);
        await notifications.add(tx, { userId: otherId, actorId: userId, kind: "friend_request" });
      });
    },

    /** Takes back or declines a request, or ends a friendship. The other one isn't told, but can't ask again for a while. */
    unfriend: (userId: string, username: string) =>
      change(userId, username, async (tx, otherId) => {
        const row = await friends.find(userId, otherId, tx);
        if (row && !row.acceptedAt && row.userId === otherId) await friends.decline(tx, otherId, userId);
        await part(tx, userId, otherId);
      }),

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
