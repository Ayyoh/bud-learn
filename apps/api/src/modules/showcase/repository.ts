import { type AchievementKey, DEFAULT_PRIVACY, type Privacy } from "@budlearn/contracts";
import { eq } from "drizzle-orm";
import type { Database } from "../../infra/db/client.ts";
import { showcase, user } from "../../infra/db/schema.ts";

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
      const { level, streak, achievements, subjects, results, battles, coins, pins } = showcase;
      const [row] = await db
        .select({ privacy: { level, streak, achievements, subjects, results, battles, coins }, pins })
        .from(showcase)
        .where(eq(showcase.userId, userId));
      return row ?? { privacy: DEFAULT_PRIVACY, pins: [] };
    },

    savePrivacy: (userId: string, privacy: Privacy) => save(userId, privacy),
    savePins: (userId: string, pins: AchievementKey[]) => save(userId, { pins }),
  };
}

export type ShowcaseRepository = ReturnType<typeof createShowcaseRepository>;
