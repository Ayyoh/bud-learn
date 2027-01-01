import { type QueryClient, queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export const subjectsQuery = queryOptions({
  queryKey: ["subjects"],
  queryFn: ({ signal }) => api.listSubjects(signal),
});

/** Chats, quizzes, flashcards, plans and progress all show the topic they belong to, so everything is loaded again. */
const refreshAll = (queryClient: QueryClient) => queryClient.invalidateQueries();

/** Goes to another page with `leave` before anything refreshes. */
export function useDeleteSubject(id: string, leave: () => Promise<void>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.deleteSubject(id),
    onSuccess: async () => {
      await leave();
      await refreshAll(queryClient);
    },
  });
}

export function useDeleteTopic() {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn: (id: string) => api.deleteTopic(id), onSettled: () => refreshAll(queryClient) });
}
