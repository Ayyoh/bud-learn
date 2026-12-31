import type { Notification } from "@budlearn/contracts";
import type { PeopleService } from "../people/index.ts";
import type { NotificationRepository } from "./repository.ts";

export function createNotificationService(notifications: NotificationRepository, people: PeopleService) {
  return {
    async list(userId: string): Promise<Notification[]> {
      const rows = await people.withPeople(await notifications.list(userId));
      return rows.map(({ id, kind, person, detail, readAt, createdAt }) => ({
        id,
        kind,
        person,
        detail,
        read: readAt !== null,
        createdAt: createdAt.toISOString(),
      }));
    },
    markRead: notifications.markRead,
    add: notifications.add,
    remove: notifications.remove,
  };
}

export type NotificationService = ReturnType<typeof createNotificationService>;
