import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { timeZone } from "@/lib/days";

export const friendsQuery = queryOptions({
  queryKey: ["friends"],
  queryFn: ({ signal }) => api.getFriends(signal),
});

/** Someone's profile, and what they are to the student. */
export const personQuery = (username: string) =>
  queryOptions({
    queryKey: ["person", username],
    queryFn: ({ signal }) => api.getPerson(username, timeZone(), signal),
  });

/** Everything that depends on who is friends with whom. */
export const friendKeys = [["friends"], ["person"], ["shared-sets"], ["notifications"]];

/** Adds, removes, blocks or unblocks someone, and brings every page that shows it up to date. */
export function useFriendChange(change: (username: string) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    // Also after a refusal, which mostly means that something changed on the other side.
    onSettled: () => Promise.all(friendKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  });
}
