import type { Drawing, DrawingDetail, SaveDrawing } from "@budlearn/contracts";
import { and, desc, eq } from "drizzle-orm";
import type { Database } from "../../infra/db/client.ts";
import { drawing } from "../../infra/db/schema.ts";

const summary = { id: drawing.id, name: drawing.name, updatedAt: drawing.updatedAt };
const toDrawing = (row: { id: string; name: string; updatedAt: Date }): Drawing => ({
  id: row.id,
  name: row.name,
  updatedAt: row.updatedAt.toISOString(),
});

export function createDrawingRepository(db: Database) {
  const owned = (userId: string, id: string) => and(eq(drawing.id, id), eq(drawing.userId, userId));

  return {
    async list(userId: string): Promise<Drawing[]> {
      const rows = await db
        .select(summary)
        .from(drawing)
        .where(eq(drawing.userId, userId))
        .orderBy(desc(drawing.updatedAt));
      return rows.map(toDrawing);
    },

    async find(userId: string, id: string): Promise<DrawingDetail | null> {
      const [row] = await db.select().from(drawing).where(owned(userId, id));
      return row ? { ...toDrawing(row), items: row.items } : null;
    },

    /** Creates the drawing or replaces its content. Null when the id belongs to another student. */
    async save(userId: string, id: string, { name, items }: SaveDrawing): Promise<Drawing | null> {
      const [row] = await db
        .insert(drawing)
        .values({ id, userId, name, items })
        .onConflictDoUpdate({
          target: drawing.id,
          set: { items, updatedAt: new Date() },
          setWhere: eq(drawing.userId, userId),
        })
        .returning(summary);
      return row ? toDrawing(row) : null;
    },

    async rename(userId: string, id: string, name: string): Promise<boolean> {
      const rows = await db
        .update(drawing)
        // Keeps its place in the list, which is ordered by when the content last changed.
        .set({ name, updatedAt: drawing.updatedAt })
        .where(owned(userId, id))
        .returning({ id: drawing.id });
      return rows.length > 0;
    },

    async delete(userId: string, id: string): Promise<boolean> {
      const rows = await db.delete(drawing).where(owned(userId, id)).returning({ id: drawing.id });
      return rows.length > 0;
    },
  };
}

export type DrawingRepository = ReturnType<typeof createDrawingRepository>;
