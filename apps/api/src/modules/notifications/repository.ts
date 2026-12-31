import type { NotificationKind, PersonNews } from "@budlearn/contracts";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import type { Database, Transaction } from "../../infra/db/client.ts";
import { notification } from "../../infra/db/schema.ts";

export type NotificationRow = typeof notification.$inferSelect;

/** Older ones are no longer news. */
const SHOWN = 30;

export function createNotificationRepository(db: Database) {
  return {
    /** Newest first. */
    list: (userId: string) =>
      db
        .select()
        .from(notification)
        .where(eq(notification.userId, userId))
        // The id keeps those of the same moment in one order.
        .orderBy(desc(notification.createdAt), desc(notification.id))
        .limit(SHOWN),

    /** One of them, or all. */
    async markRead(userId: string, id?: string): Promise<void> {
      await db
        .update(notification)
        .set({ readAt: new Date() })
        .where(and(eq(notification.userId, userId), isNull(notification.readAt), id ? eq(notification.id, id) : undefined));
    },

    async add(tx: Transaction, row: typeof notification.$inferInsert): Promise<void> {
      await tx.insert(notification).values(row);
    },

    /** Those `actorId` caused: of these kinds, or all of them. */
    async remove(tx: Transaction, userId: string, actorId: string, ...kinds: PersonNews["kind"][]): Promise<void> {
      await tx
        .delete(notification)
        .where(
          and(
            eq(notification.userId, userId),
            eq(notification.actorId, actorId),
            kinds.length > 0 ? inArray(notification.kind, kinds) : undefined,
          ),
        );
    },

    async removeAbout(tx: Transaction, userId: string, targetId: string, kinds: NotificationKind[]): Promise<void> {
      await tx
        .delete(notification)
        .where(and(eq(notification.userId, userId), eq(notification.targetId, targetId), inArray(notification.kind, kinds)));
    },
  };
}

export type NotificationRepository = ReturnType<typeof createNotificationRepository>;
