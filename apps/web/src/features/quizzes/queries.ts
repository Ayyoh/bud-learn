import type { AttemptDetail, CreateOwnQuiz, CreateQuiz } from "@budlearn/contracts";
import { type QueryClient, queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { useCollectRewards } from "@/features/rewards";
import { api } from "@/lib/api";
import { pollWhile } from "@/lib/polling";
import { saveDraft } from "./draft";

/** Checks back while anything is still being written. */
export const quizzesQuery = queryOptions({
  queryKey: ["quizzes"],
  queryFn: ({ signal }) => api.listQuizzes(signal),
  refetchInterval: ({ state }) => pollWhile(state.data?.some(({ status }) => status === "processing")),
});

export const quizQuery = (id: string) =>
  queryOptions({
    queryKey: ["quizzes", id],
    queryFn: ({ signal }) => api.getQuiz(id, signal),
    refetchInterval: ({ state }) => pollWhile(state.data?.status === "processing"),
  });

export const attemptQuery = (id: string) =>
  queryOptions({ queryKey: ["quiz-attempts", id], queryFn: ({ signal }) => api.getAttempt(id, signal) });

export const weakTopicsQuery = queryOptions({
  queryKey: ["weak-topics"],
  queryFn: ({ signal }) => api.listWeakTopics(signal),
});

/** Everything that shows quizzes or their results. */
const refresh = (queryClient: QueryClient) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: quizzesQuery.queryKey }),
    queryClient.invalidateQueries({ queryKey: weakTopicsQuery.queryKey }),
  ]);
/** Only the list, where a new quiz has to appear. */
const refreshList = (queryClient: QueryClient) =>
  queryClient.invalidateQueries({ queryKey: quizzesQuery.queryKey, exact: true });

export function useCreateQuiz(onCreated: (id: string) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (quiz: CreateQuiz) => api.createQuiz(quiz),
    onSuccess: async ({ id }) => {
      await refreshList(queryClient);
      onCreated(id);
    },
  });
}

/** `onSaved` runs as soon as the quiz is stored, and `onCreated` once the list shows it. */
export function useCreateOwnQuiz(onSaved: () => void, onCreated: (id: string) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (quiz: CreateOwnQuiz) => api.createOwnQuiz(quiz),
    onSuccess: async ({ id }) => {
      onSaved();
      await refreshList(queryClient);
      onCreated(id);
    },
  });
}

/** Goes to another page with `leave` before anything refreshes, so this one never asks for the deleted quiz. */
export function useDeleteQuiz(id: string, leave: () => Promise<void>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.deleteQuiz(id),
    onSuccess: async () => {
      saveDraft(id, null);
      await leave();
      queryClient.removeQueries({ queryKey: quizQuery(id).queryKey });
      await refresh(queryClient);
    },
  });
}

/** Keeps a graded attempt at hand for its results page, and refreshes what it changed. */
export function useKeepAttempt() {
  const queryClient = useQueryClient();
  const collectRewards = useCollectRewards();
  return (attempt: AttemptDetail) => {
    queryClient.setQueryData(attemptQuery(attempt.id).queryKey, attempt);
    void refresh(queryClient);
    collectRewards();
  };
}
