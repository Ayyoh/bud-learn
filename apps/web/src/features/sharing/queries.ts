import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api";

export const sharedSetsQuery = queryOptions({
  queryKey: ["shared-sets"],
  queryFn: ({ signal }) => api.listSharedSets(signal),
});
