import { ONLINE_FOR_MS, PEOPLE_SHOWN, type Person } from "@budlearn/contracts";
import { AppError, notFound } from "../../core/errors.ts";
import { makeUsername } from "./make-username.ts";
import type { OwnUsername, PeopleRepository } from "./repository.ts";

const taken = () => new AppError("conflict", "Someone already has this username.");
/** Two students asked for the same one at the same moment. */
const isDuplicate = (error: unknown) =>
  [error, error instanceof Error && error.cause].some((it) => it instanceof Error && "code" in it && it.code === "23505");

/** Far more than it takes to find a free username. */
const TRIES = 10;

export function createPeopleService(people: PeopleRepository) {
  /** The student's username and what they show of themselves. Whoever has no username yet gets one made from their name. */
  async function own(userId: string): Promise<OwnUsername> {
    const existing = await people.own(userId);
    if (existing) return existing;
    const name = await people.nameOf(userId);
    if (name === null) throw notFound();
    for (let tries = 0; tries < TRIES; tries++) {
      await people.give(userId, makeUsername(name, tries > 0));
      const given = await people.own(userId);
      if (given) return given;
    }
    throw new Error("Couldn't find a free username.");
  }

  return {
    own,
    username: async (userId: string) => (await own(userId)).username,
    setListed: people.setListed,
    setShowOnline: people.setShowOnline,
    sayOnline: (userId: string, now = new Date()) => people.sayOnline(userId, now),
    /** Those of these students who have BudLearn in view, unless they don't show it. */
    online: (userIds: string[], now = new Date()) => people.onlineSince(userIds, new Date(now.getTime() - ONLINE_FOR_MS)),
    setTakesRequests: people.setTakesRequests,
    setShowSeen: people.setShowSeen,
    /** Those of these students who show when they read messages and are typing. */
    showSeen: people.showSeen,
    listed: people.listed,
    /** Those closest to what was searched for. Never the ones in `leaveOut`. */
    search: (text: string, leaveOut: string[]) => people.search(text, leaveOut, PEOPLE_SHOWN),
    random: people.random,
    idOf: people.idOf,
    idsOf: people.idsOf,
    find: people.find,

    /** Puts the people into rows that carry their ids, and leaves out rows whose person can't be shown. */
    async withPeople<T extends { personId: string }>(rows: T[]): Promise<(T & { person: Person })[]> {
      const found = await people.find([...new Set(rows.map(({ personId }) => personId))]);
      return rows.flatMap((row) => {
        const person = found.get(row.personId);
        return person ? [{ ...row, person }] : [];
      });
    },

    async setUsername(userId: string, username: string): Promise<void> {
      await own(userId);
      const saved = await people.setUsername(userId, username).catch((error: unknown) => {
        if (isDuplicate(error)) return false;
        throw error;
      });
      if (!saved) throw taken();
    },
  };
}

export type PeopleService = ReturnType<typeof createPeopleService>;
