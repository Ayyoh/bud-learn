import { queryOptions, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { timeZone } from "@/lib/days";
import { celebrate } from "./celebrate";
import { gainsBetween } from "./gains";

export const rewardsQuery = queryOptions({
  queryKey: ["rewards"],
  queryFn: ({ signal }) => api.getRewards(timeZone(), signal),
});

/** One at a time, so work done in quick succession is never celebrated twice. */
let queue: Promise<void> = Promise.resolve();

/**
 * Call the result after saving something that earns rewards. It shows the new totals and celebrates what is new.
 * It gives a promise for when that is done.
 * With `quiet`, XP alone isn't worth a message, which suits things done many times in a row.
 */
export function useCollectRewards() {
  const queryClient = useQueryClient();
  const { queryKey } = rewardsQuery;
  async function collect(quiet: boolean) {
    // A refresh that began earlier may have missed what was just saved.
    await queryClient.cancelQueries({ queryKey });
    const before = queryClient.getQueryData(queryKey);
    try {
      const after = await queryClient.fetchQuery({ ...rewardsQuery, staleTime: 0 });
      const gains = before && gainsBetween(before, after);
      if (gains && (gains.highlights.length > 0 || (gains.xp > 0 && !quiet))) celebrate(gains);
    } catch {
      // The rewards are saved on the server, and show the next time they load.
      void queryClient.invalidateQueries({ queryKey });
    }
  }
  return ({ quiet = false } = {}) => {
    queue = queue.then(() => collect(quiet));
    return queue;
  };
}
