import type { Plan } from "@budlearn/contracts";
import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { timeZone } from "@/lib/days";

export const planQuery = queryOptions({
  queryKey: ["plan"],
  queryFn: ({ signal }) => api.getPlan(timeZone(), signal),
});

/** Shows the tick at once, and takes it back if it can't be saved. */
export function useTickTask() {
  const queryClient = useQueryClient();
  const show = (id: string, done: boolean) =>
    queryClient.setQueryData(
      planQuery.queryKey,
      (plan: Plan | null | undefined) =>
        plan && { ...plan, tasks: plan.tasks.map((task) => (task.id === id ? { ...task, done } : task)) },
    );
  return useMutation({
    mutationFn: ({ id, done }: { id: string; done: boolean }) => api.setTaskDone(id, done),
    onMutate: async ({ id, done }) => {
      await queryClient.cancelQueries({ queryKey: planQuery.queryKey });
      show(id, done);
    },
    onError: (_error, { id, done }) => show(id, !done),
  });
}
