import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api";

export const subjectsQuery = queryOptions({
  queryKey: ["subjects"],
  queryFn: ({ signal }) => api.listSubjects(signal),
});
