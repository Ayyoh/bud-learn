import type { Notification } from "@budlearn/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "@tanstack/react-router";
import { useEffect, useEffectEvent } from "react";
import { api } from "@/lib/api";
import { notificationsQuery } from "./queries";

/** Whether the page the student is on already shows what a notification tells. */
export function isOnPage(notification: Notification, pathname: string): boolean {
  switch (notification.kind) {
    case "quiz_ready":
    case "quiz_failed":
      return pathname === `/quizzes/${notification.targetId}`;
    case "deck_ready":
    case "deck_failed":
      return pathname === `/flashcards/${notification.targetId}`;
    case "document_ready":
    case "document_failed":
    case "guide_ready":
    case "guide_failed":
      return pathname === `/documents/${notification.targetId}`;
    case "friend_request":
      return pathname === "/friends";
    case "set_shared":
      return pathname === "/friends" || pathname === `/messages/${notification.person.username}`;
    case "group_added":
      return pathname === "/messages" || pathname.startsWith("/messages/group/");
    case "rank_up":
      // The result of the battle says so.
      return pathname.startsWith("/battles/");
    default:
      return false;
  }
}

/** The notifications that are still news on this page. */
export function useNews(notifications: Notification[]): Notification[] {
  const pathname = useLocation({ select: (location) => location.pathname });
  return notifications.filter((notification) => !notification.read && !isOnPage(notification, pathname));
}

/** Reads what the student sees happen on the page itself, so the bell stays quiet about it later too. */
export function ReadOnPage() {
  const pathname = useLocation({ select: (location) => location.pathname });
  const queryClient = useQueryClient();
  const { data } = useQuery(notificationsQuery);
  const read = useMutation({
    mutationFn: (ids: string[]) => Promise.all(ids.map((id) => api.markNotificationRead(id))),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notificationsQuery.queryKey }),
  });
  const markRead = useEffectEvent((ids: string[]) => read.mutate(ids));
  useEffect(() => {
    const seen = (data ?? []).filter((notification) => !notification.read && isOnPage(notification, pathname));
    if (seen.length > 0) markRead(seen.map(({ id }) => id));
  }, [data, pathname]);
  return null;
}
