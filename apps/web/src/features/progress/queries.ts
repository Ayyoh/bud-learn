import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { timeZone } from "@/lib/days";

/** Changes with nearly everything the student does, so it is worked out again on every visit. */
export const progressQuery = queryOptions({
  queryKey: ["progress"],
  queryFn: ({ signal }) => api.getProgress(timeZone(), signal),
});
