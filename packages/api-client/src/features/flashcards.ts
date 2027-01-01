import {
  createdSchema,
  deckDetailSchema,
  deckListSchema,
  flashcardListSchema,
  flashcardSchema,
  type CardInput,
  type CreateDeck,
  type CreateOwnDeck,
  type Review,
} from "@budlearn/contracts";
import { type Http, noContent } from "../http.ts";

export const flashcards = ({ request }: Http) => ({
  listDecks: (signal?: AbortSignal) => request("/api/decks", deckListSchema, { signal }),
  getDeck: (id: string, signal?: AbortSignal) => request(`/api/decks/${id}`, deckDetailSchema, { signal }),
  createDeck: (deck: CreateDeck) => request("/api/decks", createdSchema, { method: "POST", body: deck }),
  createOwnDeck: (deck: CreateOwnDeck) => request("/api/decks/own", createdSchema, { method: "POST", body: deck }),
  /** Writes a deck again after it failed. */
  retryDeck: (id: string) => request(`/api/decks/${id}/retry`, noContent, { method: "POST" }),
  deleteDeck: (id: string) => request(`/api/decks/${id}`, noContent, { method: "DELETE" }),
  /** The cards most worth reviewing now, from every deck. */
  listDueFlashcards: (signal?: AbortSignal) => request("/api/due-flashcards", flashcardListSchema, { signal }),
  addFlashcard: (deckId: string, card: CardInput) =>
    request(`/api/decks/${deckId}/cards`, flashcardSchema, { method: "POST", body: card }),
  editFlashcard: (id: string, card: CardInput) =>
    request(`/api/flashcards/${id}`, flashcardSchema, { method: "PUT", body: card }),
  reviewFlashcard: (id: string, review: Review) =>
    request(`/api/flashcards/${id}/reviews`, flashcardSchema, { method: "POST", body: review }),
  deleteFlashcard: (id: string) => request(`/api/flashcards/${id}`, noContent, { method: "DELETE" }),
});
