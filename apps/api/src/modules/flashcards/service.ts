import { type CardInput, type CreateDeck, type CreateOwnDeck, DECK_MAX_CARDS, type Flashcard, type Review, XP } from "@budlearn/contracts";
import { AppError, notFound } from "../../core/errors.ts";
import type { RewardService } from "../rewards/index.ts";
import type { StudyService } from "../study/index.ts";
import { type FlashcardRepository, insertCards } from "./repository.ts";

interface FlashcardDependencies {
  flashcards: FlashcardRepository;
  study: StudyService;
  rewards: RewardService;
}

export function createFlashcardService({ flashcards, study, rewards }: FlashcardDependencies) {
  return {
    create: (userId: string, deck: CreateDeck) => study.create(userId, { kind: "deck", ...deck }),

    createOwn: (userId: string, { title, topicId, cards }: CreateOwnDeck) =>
      study.createOwn(userId, { kind: "deck", title, topicId, count: cards.length }, (tx, setId) =>
        insertCards(tx, setId, cards),
      ),

    async addCard(userId: string, deckId: string, card: CardInput): Promise<Flashcard> {
      const added = await flashcards.addCard(userId, deckId, card);
      if (added === "no-deck") throw notFound();
      if (added === "full") throw new AppError("conflict", `A deck can have ${DECK_MAX_CARDS} cards.`);
      return added;
    },

    review: (userId: string, cardId: string, { timeZone, ...review }: Review) =>
      flashcards.review(userId, cardId, review, (tx) =>
        // However well it was remembered, so there is no reason to rate a card higher than it deserves.
        rewards.award(tx, userId, timeZone, [{ kind: "card", id: cardId, xp: XP.card, counts: "cards" }]),
      ),
  };
}

export type FlashcardService = ReturnType<typeof createFlashcardService>;
