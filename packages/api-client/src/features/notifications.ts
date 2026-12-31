import { notificationListSchema } from "@budlearn/contracts";
import { type Http, noContent } from "../http.ts";

export const notifications = ({ request }: Http) => ({
  listNotifications: (signal?: AbortSignal) => request("/api/notifications", notificationListSchema, { signal }),
  markNotificationsRead: () => request("/api/notifications/read", noContent, { method: "POST" }),
  markNotificationRead: (id: string) => request(`/api/notifications/${id}/read`, noContent, { method: "POST" }),
});
