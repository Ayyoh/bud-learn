import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api";

export const profileQuery = queryOptions({
  queryKey: ["profile"],
  queryFn: ({ signal }) => api.getProfile(signal),
});
