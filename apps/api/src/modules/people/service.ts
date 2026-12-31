import type { Person } from "@budlearn/contracts";
import { AppError } from "../../core/errors.ts";
import type { PeopleRepository } from "./repository.ts";

const taken = () => new AppError("conflict", "Someone already has this username.");
/** Two students asked for the same one at the same moment. */
const isDuplicate = (error: unknown) =>
  [error, error instanceof Error && error.cause].some((it) => it instanceof Error && "code" in it && it.code === "23505");

export function createPeopleService(people: PeopleRepository) {
  return {
    username: people.username,
    idOf: people.idOf,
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
      const saved = await people.setUsername(userId, username).catch((error: unknown) => {
        if (isDuplicate(error)) return false;
        throw error;
      });
      if (!saved) throw taken();
    },
  };
}

export type PeopleService = ReturnType<typeof createPeopleService>;
