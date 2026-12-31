import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { timeZone } from "@/lib/days";
import { isNotFound } from "@/lib/errors";

export const groupQuery = (id: string) =>
  queryOptions({
    queryKey: ["groups", id],
    queryFn: ({ signal }) => api.getGroup(id, signal),
    retry: (failures, error) => !isNotFound(error) && failures < 2,
  });

export const groupRankingQuery = (id: string) =>
  queryOptions({
    queryKey: ["groups", id, "ranking"],
    queryFn: ({ signal }) => api.getGroupRanking(id, timeZone(), signal),
  });

/** Changes a group, and brings its chat and the list of chats up to date. */
export function useGroupChange<Input, Output>(change: (input: Input) => Promise<Output>, onSuccess?: (output: Output) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: async (output) => {
      onSuccess?.(output);
      await Promise.all([["groups"], ["messages"]].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
  });
}
