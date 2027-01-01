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

/** What the group earns together this week. Kept apart from the rest, because it changes with everything a member does. */
export const groupGoalQuery = (id: string) =>
  queryOptions({
    queryKey: ["group-goals", id],
    queryFn: ({ signal }) => api.getGroupGoal(id, timeZone(), signal),
    // A new week begins without anything changing.
    refetchInterval: 10 * 60_000,
    retry: (failures, error) => !isNotFound(error) && failures < 2,
  });

/** Changes a group, and brings its chat and the list of chats up to date. */
export function useGroupChange<Input, Output>(change: (input: Input) => Promise<Output>, onSuccess?: (output: Output) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: async (output) => {
      onSuccess?.(output);
      await Promise.all([["groups"], ["messages"], ["group-goals"]].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
  });
}
