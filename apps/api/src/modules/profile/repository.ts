import type { LearnerProfile } from "@budlearn/contracts";
import { eq } from "drizzle-orm";
import type { Database } from "../../infra/db/client.ts";
import { learnerProfile } from "../../infra/db/schema.ts";

export function createProfileRepository(db: Database) {
  return {
    async get(userId: string): Promise<LearnerProfile> {
      const [profile] = await db
        .select({ level: learnerProfile.level, about: learnerProfile.about })
        .from(learnerProfile)
        .where(eq(learnerProfile.userId, userId));
      return profile ?? { level: null, about: "" };
    },

    async save(userId: string, { level, about }: LearnerProfile): Promise<void> {
      await db
        .insert(learnerProfile)
        .values({ userId, level, about })
        .onConflictDoUpdate({ target: learnerProfile.userId, set: { level, about, updatedAt: new Date() } });
    },
  };
}

export type ProfileRepository = ReturnType<typeof createProfileRepository>;
