import type { Person } from "@budlearn/contracts";
import { and, eq, inArray } from "drizzle-orm";
import type { Database } from "../../infra/db/client.ts";
import { picture, studentLook, user, username } from "../../infra/db/schema.ts";

export function createPeopleRepository(db: Database) {
  return {
    async username(userId: string): Promise<string | null> {
      const [row] = await db.select({ username: username.username }).from(username).where(eq(username.userId, userId));
      return row?.username ?? null;
    },

    /** Whose username this is. */
    async idOf(name: string): Promise<string | null> {
      const [row] = await db.select({ userId: username.userId }).from(username).where(eq(username.username, name));
      return row?.userId ?? null;
    },

    /** False when someone else has it. */
    async setUsername(userId: string, name: string): Promise<boolean> {
      return db.transaction(async (tx) => {
        const [taken] = await tx.select({ userId: username.userId }).from(username).where(eq(username.username, name));
        if (taken) return taken.userId === userId;
        const changed = await tx.update(username).set({ username: name }).where(eq(username.userId, userId)).returning();
        if (changed.length === 0) await tx.insert(username).values({ userId, username: name });
        return true;
      });
    },

    /** What shows of these students in a list, by id. Those without a username are left out. */
    async find(userIds: string[]): Promise<Map<string, Person>> {
      if (userIds.length === 0) return new Map();
      const rows = await db
        .select({
          id: user.id,
          person: { username: username.username, name: user.name, border: studentLook.border, avatar: picture.id },
        })
        .from(user)
        .innerJoin(username, eq(username.userId, user.id))
        .leftJoin(studentLook, eq(studentLook.userId, user.id))
        .leftJoin(picture, and(eq(picture.userId, user.id), eq(picture.kind, "avatar")))
        .where(inArray(user.id, userIds));
      return new Map(rows.map(({ id, person }) => [id, person]));
    },
  };
}

export type PeopleRepository = ReturnType<typeof createPeopleRepository>;
