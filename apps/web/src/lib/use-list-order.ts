import type { SortableList } from "@budlearn/contracts";
import { type QueryKey, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

/** Shows a list's new order at once, and puts the old one back if it can't be saved. */
export function useListOrder(list: SortableList, queryKey: QueryKey) {
  const queryClient = useQueryClient();
  const mutationKey = ["order", list];
  const { mutate, isError } = useMutation({
    mutationKey,
    // One at a time, so the last order the student chose is the one that stays.
    scope: { id: `order-${list}` },
    mutationFn: (ids: string[]) => api.saveOrder(list, ids),
    onMutate: async (ids) => {
      const place = new Map(ids.map((id, index) => [id, index]));
      queryClient.setQueryData<{ id: string }[]>(queryKey, (items) =>
        items?.toSorted((a, b) => (place.get(a.id) ?? -1) - (place.get(b.id) ?? -1)),
      );
      await queryClient.cancelQueries({ queryKey, exact: true });
    },
    onSettled: () => {
      // While another change waits to be saved, the server's order is already out of date.
      if (queryClient.isMutating({ mutationKey }) === 1) return queryClient.invalidateQueries({ queryKey, exact: true });
    },
  });
  return { onSort: (ids: string[]) => mutate(ids), failed: isError };
}
