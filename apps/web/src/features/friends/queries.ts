import { ONLINE_SIGN_MS } from "@budlearn/contracts";
import { keepPreviousData, queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { timeZone } from "@/lib/days";

export const friendsQuery = queryOptions({
  queryKey: ["friends"],
  queryFn: ({ signal }) => api.getFriends(signal),
});

/** For where it shows who is online, which is asked again while the page is in view. */
export const liveFriendsQuery = queryOptions({ ...friendsQuery, refetchInterval: ONLINE_SIGN_MS, refetchOnMount: "always" });

/** A random few to get to know. They stay the same until the student asks for others. */
export const randomPeopleQuery = queryOptions({
  queryKey: ["people", "random"],
  queryFn: ({ signal }) => api.findPeople("", signal),
  staleTime: Infinity,
});

/** People whose name or username is close to what was typed. */
export const peopleSearchQuery = (search: string) =>
  queryOptions({
    queryKey: ["people", "search", search],
    queryFn: ({ signal }) => api.findPeople(search, signal),
    enabled: search !== "",
    placeholderData: keepPreviousData,
  });

/** Someone's profile, and what they are to the student. */
export const personQuery = (username: string) =>
  queryOptions({
    queryKey: ["person", username],
    queryFn: ({ signal }) => api.getPerson(username, timeZone(), signal),
  });

/** Everything that depends on who is friends with whom. */
export const friendKeys = [["friends"], ["person"], ["shared-sets"], ["weekly-ranking"], ["notifications"]];

/** Adds, removes, blocks or unblocks someone, and brings every page that shows it up to date. */
export function useFriendChange(change: (username: string) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    // Also after a refusal, which mostly means that something changed on the other side.
    onSettled: () => Promise.all(friendKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  });
}
