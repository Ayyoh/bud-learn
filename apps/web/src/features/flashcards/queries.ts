import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api";

const POLL_MS = 1500;

/** Checks back while anything is still being written. */
export const decksQuery = queryOptions({
  queryKey: ["decks"],
  queryFn: ({ signal }) => api.listDecks(signal),
  refetchInterval: ({ state }) => (state.data?.some(({ status }) => status === "processing") ? POLL_MS : false),
});

export const deckQuery = (id: string) =>
  queryOptions({
    queryKey: ["decks", id],
    queryFn: ({ signal }) => api.getDeck(id, signal),
    refetchInterval: ({ state }) => (state.data?.status === "processing" ? POLL_MS : false),
  });

/** Loaded once per session: refreshing halfway would change the cards under the student. */
export const dueCardsQuery = (deckId: string | undefined, session: number) =>
  queryOptions({
    queryKey: ["due-flashcards", deckId, session],
    queryFn: ({ signal }) => api.listDueFlashcards(deckId, signal),
    staleTime: Infinity,
    gcTime: 0,
  });
