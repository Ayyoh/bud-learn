import { NO_PICTURES, type PictureKind, type Pictures } from "@budlearn/contracts";
import { and, eq } from "drizzle-orm";
import type { Database } from "../../infra/db/client.ts";
import { picture } from "../../infra/db/schema.ts";

export function createPictureRepository(db: Database) {
  const ofKind = (userId: string, kind: PictureKind) => and(eq(picture.userId, userId), eq(picture.kind, kind));

  return {
    async list(userId: string): Promise<Pictures> {
      const rows = await db.select({ kind: picture.kind, id: picture.id }).from(picture).where(eq(picture.userId, userId));
      return { ...NO_PICTURES, ...Object.fromEntries(rows.map(({ kind, id }) => [kind, id])) };
    },

    async ownerOf(id: string): Promise<string | null> {
      const [row] = await db.select({ userId: picture.userId }).from(picture).where(eq(picture.id, id));
      return row?.userId ?? null;
    },

    /** Returns the ids of what it replaced. */
    async replace(userId: string, kind: PictureKind, id: string): Promise<string[]> {
      return db.transaction(async (tx) => {
        const old = await tx.delete(picture).where(ofKind(userId, kind)).returning({ id: picture.id });
        await tx.insert(picture).values({ id, userId, kind });
        return old.map((row) => row.id);
      });
    },

    async remove(userId: string, kind: PictureKind): Promise<string[]> {
      const old = await db.delete(picture).where(ofKind(userId, kind)).returning({ id: picture.id });
      return old.map((row) => row.id);
    },
  };
}

export type PictureRepository = ReturnType<typeof createPictureRepository>;
