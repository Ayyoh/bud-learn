import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api";

export const profileQuery = queryOptions({
  queryKey: ["profile"],
  queryFn: ({ signal }) => api.getProfile(signal),
});

/** Changes with nearly everything the student does, so it is counted again on every visit. */
export const statisticsQuery = queryOptions({
  queryKey: ["statistics"],
  queryFn: ({ signal }) => api.getStatistics(signal),
});
