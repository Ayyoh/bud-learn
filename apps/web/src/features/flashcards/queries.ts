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

/** Every card in the deck, however recently it was reviewed, starting with the ones known least. */
async function wholeDeck(deckId: string, signal: AbortSignal) {
  const { cards } = await api.getDeck(deckId, signal);
  return cards.toSorted((a, b) => a.schedule.dueAt.localeCompare(b.schedule.dueAt));
}

/**
 * One deck's cards, or without a deck, the ones most worth reviewing from all of them. Loaded once per session:
 * refreshing halfway would change the cards under the student.
 */
export const reviewCardsQuery = (deckId: string | undefined, session: number) =>
  queryOptions({
    queryKey: ["review-cards", deckId, session],
    queryFn: ({ signal }) => (deckId ? wholeDeck(deckId, signal) : api.listDueFlashcards(signal)),
    staleTime: Infinity,
    gcTime: 0,
  });
