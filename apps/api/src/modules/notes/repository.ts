import type { Note, NoteInput } from "@budlearn/contracts";
import { and, asc, eq, gte, isNotNull, isNull, lte, type SQL } from "drizzle-orm";
import type { Database } from "../../infra/db/client.ts";
import { calendarNote } from "../../infra/db/schema.ts";

const MAX_REMINDERS = 100;

const columns = {
  id: calendarNote.id,
  date: calendarNote.date,
  time: calendarNote.time,
  text: calendarNote.text,
  dismissedAt: calendarNote.dismissedAt,
};
const toNote = ({ dismissedAt, ...note }: Omit<Note, "dismissed"> & { dismissedAt: Date | null }): Note => ({
  ...note,
  dismissed: dismissedAt !== null,
});

export function createNoteRepository(db: Database) {
  const owned = (userId: string, id: string) => and(eq(calendarNote.id, id), eq(calendarNote.userId, userId));
  const change = async (userId: string, id: string, values: Partial<typeof calendarNote.$inferInsert>) =>
    (await db.update(calendarNote).set(values).where(owned(userId, id)).returning({ id: calendarNote.id })).length > 0;
  const select = (userId: string, which: SQL | undefined) =>
    db
      .select(columns)
      .from(calendarNote)
      .where(and(eq(calendarNote.userId, userId), which))
      .orderBy(asc(calendarNote.date), asc(calendarNote.time), asc(calendarNote.createdAt));

  return {
    between: async (userId: string, from: string, to: string) =>
      (await select(userId, and(gte(calendarNote.date, from), lte(calendarNote.date, to)))).map(toNote),

    /** Reminders the student hasn't dismissed, soonest first, whether or not their time has come. */
    reminders: async (userId: string) =>
      (await select(userId, and(isNotNull(calendarNote.time), isNull(calendarNote.dismissedAt))).limit(MAX_REMINDERS)).map(toNote),

    async create(userId: string, note: NoteInput): Promise<void> {
      await db.insert(calendarNote).values({ ...note, userId });
    },
    /** An edited reminder is due again. */
    edit: (userId: string, id: string, note: NoteInput) => change(userId, id, { ...note, dismissedAt: null }),
    dismiss: (userId: string, id: string) => change(userId, id, { dismissedAt: new Date() }),
    delete: async (userId: string, id: string) =>
      (await db.delete(calendarNote).where(owned(userId, id)).returning({ id: calendarNote.id })).length > 0,
  };
}

export type NoteRepository = ReturnType<typeof createNoteRepository>;
