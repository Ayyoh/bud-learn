import { sql } from "drizzle-orm";
import type { Transaction } from "./client.ts";

/** Each use needs its own number, or unrelated requests would wait for each other. */
const LOCKS = { tutorUsage: 0, documents: 1, studySets: 2, rewards: 3, battles: 4, friends: 5, messages: 6, groups: 7, reports: 8 } as const;

/** Makes one student's requests of a kind take turns until the transaction ends, so a limit can't be slipped past. */
export async function lockStudent(tx: Transaction, userId: string, lock: keyof typeof LOCKS): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${userId}, ${LOCKS[lock]}))`);
}
