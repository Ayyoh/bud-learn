import type { NotificationKind } from "@budlearn/contracts";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import type { Database, Transaction } from "../../infra/db/client.ts";
import { notification } from "../../infra/db/schema.ts";

/** Older ones are no longer news. */
const SHOWN = 30;

export function createNotificationRepository(db: Database) {
  return {
    /** Newest first. */
    list: (userId: string) =>
      db
        .select({
          id: notification.id,
          kind: notification.kind,
          personId: notification.actorId,
          detail: notification.detail,
          readAt: notification.readAt,
          createdAt: notification.createdAt,
        })
        .from(notification)
        .where(eq(notification.userId, userId))
        .orderBy(desc(notification.createdAt))
        .limit(SHOWN),

    async markRead(userId: string): Promise<void> {
      await db
        .update(notification)
        .set({ readAt: new Date() })
        .where(and(eq(notification.userId, userId), isNull(notification.readAt)));
    },

    /** Part of the change it tells about, so there is never one without the other. */
    async add(tx: Transaction, row: { userId: string; actorId: string; kind: NotificationKind; detail?: string }): Promise<void> {
      await tx.insert(notification).values(row);
    },

    /** Takes back what `actorId` caused, because it no longer applies. */
    async remove(tx: Transaction, userId: string, actorId: string, ...kinds: NotificationKind[]): Promise<void> {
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
  };
}

export type NotificationRepository = ReturnType<typeof createNotificationRepository>;
