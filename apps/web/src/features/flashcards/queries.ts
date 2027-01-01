import type { CardInput, CreateDeck, CreateOwnDeck } from "@budlearn/contracts";
import { type QueryClient, queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { pollWhile } from "@/lib/polling";

/** Checks back while anything is still being written. */
export const decksQuery = queryOptions({
  queryKey: ["decks"],
  queryFn: ({ signal }) => api.listDecks(signal),
  refetchInterval: ({ state }) => pollWhile(state.data?.some(({ status }) => status === "processing")),
});

export const deckQuery = (id: string) =>
  queryOptions({
    queryKey: ["decks", id],
    queryFn: ({ signal }) => api.getDeck(id, signal),
    refetchInterval: ({ state }) => pollWhile(state.data?.status === "processing"),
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

/** Every deck, and the list of them. */
const refresh = (queryClient: QueryClient) => queryClient.invalidateQueries({ queryKey: decksQuery.queryKey });
/** Only the list, where a new deck has to appear. */
const refreshList = (queryClient: QueryClient) =>
  queryClient.invalidateQueries({ queryKey: decksQuery.queryKey, exact: true });

export function useRefreshDecks() {
  const queryClient = useQueryClient();
  return () => void refresh(queryClient);
}

export function useCreateDeck(onCreated: (id: string) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (deck: CreateDeck) => api.createDeck(deck),
    onSuccess: async ({ id }) => {
      await refreshList(queryClient);
      onCreated(id);
    },
  });
}

/** `onSaved` runs as soon as the deck is stored, and `onCreated` once the list shows it. */
export function useCreateOwnDeck(onSaved: () => void, onCreated: (id: string) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (deck: CreateOwnDeck) => api.createOwnDeck(deck),
    onSuccess: async ({ id }) => {
      onSaved();
      await refreshList(queryClient);
      onCreated(id);
    },
  });
}

/** Goes to another page with `leave` before anything refreshes, so this one never asks for the deleted deck. */
export function useDeleteDeck(id: string, leave: () => Promise<void>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.deleteDeck(id),
    onSuccess: async () => {
      await leave();
      queryClient.removeQueries({ queryKey: deckQuery(id).queryKey });
      await refresh(queryClient);
    },
  });
}

/** Adds or changes a card with `save`, and finishes once its deck shows it. */
export function useSaveCard(save: (card: CardInput) => Promise<unknown>, onSaved: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: save,
    onSuccess: async () => {
      await refresh(queryClient);
      onSaved();
    },
  });
}

export function useDeleteCard() {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn: (id: string) => api.deleteFlashcard(id), onSettled: () => refresh(queryClient) });
}
