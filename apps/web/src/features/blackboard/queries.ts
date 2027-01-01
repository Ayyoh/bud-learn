import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api";

export const drawingsQuery = queryOptions({
  queryKey: ["drawings"],
  queryFn: ({ signal }) => api.listDrawings(signal),
});
