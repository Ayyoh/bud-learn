import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api";

const CHECK_MS = 30_000;

/** News comes in by itself (`app/live-updates.tsx`). Asking now and then helps when that connection fails. */
export const notificationsQuery = queryOptions({
  queryKey: ["notifications"],
  queryFn: ({ signal }) => api.listNotifications(signal),
  refetchInterval: CHECK_MS,
});
