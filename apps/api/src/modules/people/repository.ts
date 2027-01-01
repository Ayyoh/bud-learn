import type { Person } from "@budlearn/contracts";
import { and, desc, eq, gt, inArray, notInArray, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Database } from "../../infra/db/client.ts";
import { picture, studentLook, user, username } from "../../infra/db/schema.ts";

/** How alike a search and a name must be, from 0 to 1. Finds Freddy for Freddie, but not Fred for Frida. */
const ALIKE = 0.4;

/** What a student decides about how others find them. */
export interface OwnUsername {
  username: string;
  listed: boolean;
  showOnline: boolean;
  takesRequests: boolean;
  showSeen: boolean;
}

const bannerPicture = alias(picture, "banner_picture");

export function createPeopleRepository(db: Database) {
  /** What shows of a student in a list. */
  const selectPeople = () =>
    db
      .select({
        id: user.id,
        person: {
          username: username.username,
          name: user.name,
          border: studentLook.border,
          avatar: picture.id,
          banner: studentLook.banner,
          bannerPicture: bannerPicture.id,
        },
      })
      .from(user)
      .innerJoin(username, eq(username.userId, user.id))
      .leftJoin(studentLook, eq(studentLook.userId, user.id))
      .leftJoin(picture, and(eq(picture.userId, user.id), eq(picture.kind, "avatar")))
      .leftJoin(bannerPicture, and(eq(bannerPicture.userId, user.id), eq(bannerPicture.kind, "banner")));

  return {
    async own(userId: string): Promise<OwnUsername | null> {
      const [row] = await db
        .select({ username: username.username, listed: username.listed, showOnline: username.showOnline, takesRequests: username.takesRequests, showSeen: username.showSeen })
        .from(username)
        .where(eq(username.userId, userId));
      return row ?? null;
    },

    async nameOf(userId: string): Promise<string | null> {
      const [row] = await db.select({ name: user.name }).from(user).where(eq(user.id, userId));
      return row?.name ?? null;
    },

    /** Gives a student without a username this one, unless someone else has it. */
    async give(userId: string, name: string): Promise<void> {
      await db.insert(username).values({ userId, username: name }).onConflictDoNothing();
    },

    async setListed(userId: string, listed: boolean): Promise<void> {
      await db.update(username).set({ listed }).where(eq(username.userId, userId));
    },

    /** Whoever stops showing it is offline to others right away. */
    async setShowOnline(userId: string, showOnline: boolean): Promise<void> {
      await db
        .update(username)
        .set({ showOnline, ...(!showOnline && { onlineAt: null }) })
        .where(eq(username.userId, userId));
    },

    async setTakesRequests(userId: string, takesRequests: boolean): Promise<void> {
      await db.update(username).set({ takesRequests }).where(eq(username.userId, userId));
    },

    async setShowSeen(userId: string, showSeen: boolean): Promise<void> {
      await db.update(username).set({ showSeen }).where(eq(username.userId, userId));
    },

    /** Those of these students who show when they read messages and are typing. */
    async showSeen(userIds: string[]): Promise<Set<string>> {
      const rows = await db
        .select({ userId: username.userId })
        .from(username)
        .where(and(inArray(username.userId, userIds), eq(username.showSeen, true)));
      return new Set(rows.map(({ userId }) => userId));
    },

    /** Those of these students who show up in suggestions and searches. */
    async listed(userIds: string[]): Promise<Set<string>> {
      const rows = await db
        .select({ userId: username.userId })
        .from(username)
        .where(and(inArray(username.userId, userIds), eq(username.listed, true)));
      return new Set(rows.map(({ userId }) => userId));
    },

    async sayOnline(userId: string, at: Date): Promise<void> {
      await db
        .update(username)
        .set({ onlineAt: at })
        .where(and(eq(username.userId, userId), eq(username.showOnline, true)));
    },

    /** Those of these students who gave a sign after this moment. */
    async onlineSince(userIds: string[], since: Date): Promise<Set<string>> {
      const rows = await db
        .select({ userId: username.userId })
        .from(username)
        .where(and(inArray(username.userId, userIds), gt(username.onlineAt, since)));
      return new Set(rows.map(({ userId }) => userId));
    },

    /** People to suggest, picked at random from everyone or from `among`. Only those who want that and can be asked. */
    random: (leaveOut: string[], limit: number, among?: string[]): Promise<{ id: string; person: Person }[]> =>
      selectPeople()
        .where(
          and(
            eq(username.listed, true),
            eq(username.takesRequests, true),
            notInArray(user.id, leaveOut),
            among && inArray(user.id, among),
          ),
        )
        .orderBy(sql`random()`)
        .limit(limit),

    /** People whose name or username contains or resembles the text, the closest first. Expects it in small letters. */
    async search(text: string, leaveOut: string[], limit: number): Promise<Person[]> {
      const name = sql`lower(${user.name})`;
      const isExact = eq(username.username, text);
      const contains = sql<boolean>`(position(${text} in ${name}) > 0 or position(${text} in ${username.username}) > 0)`;
      const starts = sql<boolean>`(starts_with(${name}, ${text}) or starts_with(${username.username}, ${text}))`;
      const likeness = sql<number>`greatest(word_similarity(${text}, ${name}), word_similarity(${text}, ${username.username}))`;
      const rows = await selectPeople()
        .where(
          and(notInArray(user.id, leaveOut), or(isExact, and(eq(username.listed, true), or(contains, sql`${likeness} >= ${ALIKE}`)))),
        )
        .orderBy(desc(isExact), desc(starts), desc(contains), desc(likeness), user.name)
        .limit(limit);
      return rows.map(({ person }) => person);
    },

    /** Whose usernames these are. Those that nobody has are left out. */
    async idsOf(names: string[]): Promise<Map<string, string>> {
      if (names.length === 0) return new Map();
      const rows = await db.select().from(username).where(inArray(username.username, names));
      return new Map(rows.map((row) => [row.username, row.userId]));
    },

    /** Whose username this is. */
    async idOf(name: string): Promise<string | null> {
      const [row] = await db.select({ userId: username.userId }).from(username).where(eq(username.username, name));
      return row?.userId ?? null;
    },

    /** False when someone else has it. */
    async setUsername(userId: string, name: string): Promise<boolean> {
      const [taken] = await db.select({ userId: username.userId }).from(username).where(eq(username.username, name));
      if (taken) return taken.userId === userId;
      await db.update(username).set({ username: name }).where(eq(username.userId, userId));
      return true;
    },

    /** These students by id. Those without a username are left out. */
    async find(userIds: string[]): Promise<Map<string, Person>> {
      if (userIds.length === 0) return new Map();
      const rows = await selectPeople().where(inArray(user.id, userIds));
      return new Map(rows.map(({ id, person }) => [id, person]));
    },
  };
}

export type PeopleRepository = ReturnType<typeof createPeopleRepository>;
