import type { Battle, SearchBattle } from "@budlearn/contracts";
import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { isNotFound } from "@/lib/errors";

const CHALLENGE_MS = 4000;
const SEARCH_MS = 1500;
const BATTLE_MS = 1000;
/** While only the other player still has to answer. */
const WAITING_MS = 500;
const MIN_MS = 50;

export const battlesQuery = queryOptions({
  queryKey: ["battles"],
  queryFn: ({ signal }) => api.getBattles(signal),
});

/** Keeps asking, in the background too, because a student who goes quiet counts as gone. */
export const searchQuery = (search: SearchBattle) =>
  queryOptions({
    queryKey: ["battle-search", search],
    queryFn: ({ signal }) => api.searchBattle(search, signal),
    refetchInterval: ({ state }) => (state.data?.battleId || state.data?.declined ? false : SEARCH_MS),
    refetchIntervalInBackground: true,
    staleTime: 0,
    gcTime: 0,
  });

/** Friends who are waiting for the student. Checked on every page while it is in view. */
export const challengesQuery = queryOptions({
  queryKey: ["battle-challenges"],
  queryFn: ({ signal }) => api.listChallenges(signal),
  refetchInterval: CHALLENGE_MS,
});

/** How long to wait before asking again. Right when the next question opens, so both players see it at the same time. */
function untilNews({ now, nextAt, question }: Battle): number {
  if (nextAt) return Math.min(BATTLE_MS, Math.max(MIN_MS, Date.parse(nextAt) - Date.parse(now) + MIN_MS));
  return question?.response == null ? BATTLE_MS : WAITING_MS;
}

export const battleQuery = (id: string) =>
  queryOptions({
    queryKey: ["battle", id],
    queryFn: ({ signal }) => api.getBattle(id, signal),
    refetchInterval: ({ state: { data, error } }) => {
      if (data?.result || isNotFound(error)) return false;
      return data ? untilNews(data) : BATTLE_MS;
    },
    refetchIntervalInBackground: true,
    retry: (failures, error) => !isNotFound(error) && failures < 3,
  });

/** What the server's clock says, given when its last answer arrived. The student's own clock may be off. */
export const serverNow = (battle: Battle, receivedAt: number, now: number) => Date.parse(battle.now) + (now - receivedAt);
