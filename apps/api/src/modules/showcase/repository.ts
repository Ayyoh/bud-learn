import { type AchievementKey, DEFAULT_PRIVACY, type Privacy } from "@budlearn/contracts";
import { eq, inArray } from "drizzle-orm";
import type { Database } from "../../infra/db/client.ts";
import { showcase, user } from "../../infra/db/schema.ts";

const { level, streak, achievements, subjects, results, battles, coins, pins } = showcase;
const privacy = { level, streak, achievements, subjects, results, battles, coins };

export function createShowcaseRepository(db: Database) {
  const save = async (userId: string, values: Partial<typeof showcase.$inferInsert>) => {
    await db
      .insert(showcase)
      .values({ userId, ...values })
      .onConflictDoUpdate({ target: showcase.userId, set: values });
  };

  return {
    async owner(userId: string): Promise<{ name: string; createdAt: Date } | null> {
      const [row] = await db.select({ name: user.name, createdAt: user.createdAt }).from(user).where(eq(user.id, userId));
      return row ?? null;
    },

    async settings(userId: string): Promise<{ privacy: Privacy; pins: AchievementKey[] }> {
      const [row] = await db
        .select({ privacy, pins })
        .from(showcase)
        .where(eq(showcase.userId, userId));
      return row ?? { privacy: DEFAULT_PRIVACY, pins: [] };
    },

    /** What each of these students lets others see. */
    async privacies(userIds: string[]): Promise<Map<string, Privacy>> {
      const rows = await db.select({ userId: showcase.userId, privacy }).from(showcase).where(inArray(showcase.userId, userIds));
      const chosen = new Map(rows.map((row) => [row.userId, row.privacy]));
      return new Map(userIds.map((userId) => [userId, chosen.get(userId) ?? DEFAULT_PRIVACY]));
    },

    savePrivacy: (userId: string, privacy: Privacy) => save(userId, privacy),
    savePins: (userId: string, pins: AchievementKey[]) => save(userId, { pins }),
  };
}

export type ShowcaseRepository = ReturnType<typeof createShowcaseRepository>;
