import type { Calendar } from "@budlearn/contracts";
import { keepPreviousData, type QueryClient, queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { useCollectRewards } from "@/features/rewards";
import { subjectsQuery } from "@/features/subjects";
import { api } from "@/lib/api";
import { timeZone } from "@/lib/days";

const CALENDAR = ["calendar"];

export const calendarQuery = (from: string, to: string) =>
  queryOptions({
    queryKey: [...CALENDAR, from, to],
    queryFn: ({ signal }) => api.getCalendar({ from, to, timeZone: timeZone() }, signal),
    placeholderData: keepPreviousData,
  });

export const remindersQuery = queryOptions({
  queryKey: ["reminders"],
  queryFn: ({ signal }) => api.listReminders(signal),
});

const refresh = (queryClient: QueryClient) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: CALENDAR }),
    queryClient.invalidateQueries({ queryKey: remindersQuery.queryKey }),
    // A goal can bring new topics with it.
    queryClient.invalidateQueries({ queryKey: subjectsQuery.queryKey }),
  ]);

/** Changes something on the calendar, and finishes once the calendar shows it. */
export function useCalendarChange<Input, Result>(change: (input: Input) => Promise<Result>) {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn: change, onSuccess: () => refresh(queryClient) });
}

/** Shows the tick at once, and takes it back if it can't be saved. */
export function useTickTask() {
  const queryClient = useQueryClient();
  const collectRewards = useCollectRewards();
  const show = (id: string, done: boolean) =>
    queryClient.setQueriesData<Calendar>(
      { queryKey: CALENDAR },
      (calendar) =>
        calendar && { ...calendar, tasks: calendar.tasks.map((task) => (task.id === id ? { ...task, done } : task)) },
    );
  return useMutation({
    mutationFn: ({ id, done }: { id: string; done: boolean }) => api.setTaskDone(id, done, timeZone()),
    onMutate: async ({ id, done }) => {
      await queryClient.cancelQueries({ queryKey: CALENDAR });
      show(id, done);
    },
    onError: (_error, { id, done }) => show(id, !done),
    onSuccess: (_result, { done }) => {
      if (done) collectRewards();
      return queryClient.invalidateQueries({ queryKey: CALENDAR });
    },
  });
}
