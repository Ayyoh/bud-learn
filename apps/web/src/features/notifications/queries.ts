import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api";

const CHECK_MS = 5_000;

/** Asked for again every few seconds while the page is in view, so news shows by itself. */
export const notificationsQuery = queryOptions({
  queryKey: ["notifications"],
  queryFn: ({ signal }) => api.listNotifications(signal),
  refetchInterval: CHECK_MS,
});
