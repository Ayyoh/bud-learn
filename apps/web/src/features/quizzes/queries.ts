import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api";

const POLL_MS = 1500;

/** Checks back while anything is still being written. */
export const quizzesQuery = queryOptions({
  queryKey: ["quizzes"],
  queryFn: ({ signal }) => api.listQuizzes(signal),
  refetchInterval: ({ state }) => (state.data?.some(({ status }) => status === "processing") ? POLL_MS : false),
});

export const quizQuery = (id: string) =>
  queryOptions({
    queryKey: ["quizzes", id],
    queryFn: ({ signal }) => api.getQuiz(id, signal),
    refetchInterval: ({ state }) => (state.data?.status === "processing" ? POLL_MS : false),
  });

export const attemptQuery = (id: string) =>
  queryOptions({ queryKey: ["quiz-attempts", id], queryFn: ({ signal }) => api.getAttempt(id, signal) });

export const weakTopicsQuery = queryOptions({
  queryKey: ["weak-topics"],
  queryFn: ({ signal }) => api.listWeakTopics(signal),
});
