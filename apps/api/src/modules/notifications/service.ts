import type { Milestone, Notification, PersonNews, WorkNews } from "@budlearn/contracts";
import type { Transaction } from "../../infra/db/client.ts";
import type { PeopleService } from "../people/index.ts";
import type { NotificationRepository, NotificationRow } from "./repository.ts";

/** What the AI makes in the background. */
type Work = "quiz" | "deck" | "document" | "guide";

const kindsOf = (work: Work): WorkNews["kind"][] => [`${work}_ready`, `${work}_failed`];
const isAbout = <K extends Notification["kind"]>(row: NotificationRow, ...kinds: K[]): row is NotificationRow & { kind: K } =>
  (kinds as string[]).includes(row.kind);

export function createNotificationService(notifications: NotificationRepository, people: PeopleService) {
  return {
    async list(userId: string): Promise<Notification[]> {
      const rows = await notifications.list(userId);
      const found = await people.find([...new Set(rows.flatMap(({ actorId }) => actorId ?? []))]);
      return rows.flatMap((row): Notification[] => {
        const { id, detail, targetId } = row;
        const shared = { id, detail, read: row.readAt !== null, createdAt: row.createdAt.toISOString() };
        if (isAbout(row, "level_up", "rank_up", "achievement")) return [{ ...shared, kind: row.kind }];
        if (isAbout(row, "friend_request", "friend_accepted", "set_shared", "challenge_missed", "group_added")) {
          // Someone who can't be shown leaves nothing to tell.
          const person = row.actorId && found.get(row.actorId);
          return person ? [{ ...shared, kind: row.kind, person }] : [];
        }
        return targetId ? [{ ...shared, kind: row.kind as WorkNews["kind"], targetId }] : [];
      });
    },
    markRead: notifications.markRead,

    // The rest is part of the change it tells about, in the same transaction, so there is never one without the other.

    /** Tells about what another student did. `at` is for what is only noticed later. */
    add: (tx: Transaction, { at, ...row }: { userId: string; actorId: string; kind: PersonNews["kind"]; detail?: string; at?: Date }) =>
      notifications.add(tx, { ...row, ...(at && { createdAt: at }) }),
    /** Takes back what `actorId` caused, because it no longer applies. */
    remove: notifications.remove,

    /** Tells that background work is over, in place of what was said about an earlier try. */
    async finished(
      tx: Transaction,
      { work, failed, ...row }: { userId: string; work: Work; targetId: string; detail: string; failed: boolean },
    ): Promise<void> {
      await notifications.removeAbout(tx, row.userId, row.targetId, kindsOf(work));
      await notifications.add(tx, { ...row, kind: failed ? `${work}_failed` : `${work}_ready` });
    },
    /** For work that is tried again, or whose result is deleted. */
    forget: (tx: Transaction, userId: string, targetId: string, ...works: Work[]) =>
      notifications.removeAbout(tx, userId, targetId, works.flatMap(kindsOf)),

    /** Keeps what a student reached. */
    reached: (tx: Transaction, userId: string, kind: Milestone["kind"], detail: string) =>
      notifications.add(tx, { userId, kind, detail }),
  };
}

export type NotificationService = ReturnType<typeof createNotificationService>;
