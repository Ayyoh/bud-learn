import type { SortableList } from "@budlearn/contracts";
import { sql } from "drizzle-orm";
import type { Database } from "../../infra/db/client.ts";
import { document, studySet, subject } from "../../infra/db/schema.ts";

const targets = {
  documents: { table: document, only: sql`` },
  quizzes: { table: studySet, only: sql`and ${studySet.kind} = 'quiz'` },
  decks: { table: studySet, only: sql`and ${studySet.kind} = 'deck'` },
  subjects: { table: subject, only: sql`` },
};

export function createOrderingRepository(db: Database) {
  return {
    /** Ids that aren't the student's, or no longer exist, are passed over. Written in SQL so nothing counts as edited. */
    async save(userId: string, list: SortableList, ids: string[]): Promise<void> {
      const { table, only } = targets[list];
      await db.execute(sql`
        update ${table} set list_position = sorted.position
        from jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb) with ordinality as sorted(id, position)
        where ${table.id} = sorted.id::uuid and ${table.userId} = ${userId} ${only}`);
    },
  };
}

export type OrderingRepository = ReturnType<typeof createOrderingRepository>;
