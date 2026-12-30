import { z } from "zod";
import { idSchema } from "./ids.ts";
import { timeZoneSchema } from "./progress.ts";
import { reviewRatings } from "./schedule.ts";
import { difficultySchema, newOwnSetSchema, newStudySetSchema, originSchema, studySetSchema } from "./study.ts";

export const DECK_SIZES = [10, 20, 30] as const;

export const createDeckSchema = newStudySetSchema.extend({ count: z.literal(DECK_SIZES) });

export const DECK_MAX_CARDS = 100;

/** A card as the student writes or edits it. */
export const cardInputSchema = z.object({
  front: z.string().trim().min(1, "Enter a question.").max(500, "Use 500 characters or fewer."),
  back: z.string().trim().min(1, "Enter an answer.").max(1000, "Use 1,000 characters or fewer."),
  difficulty: difficultySchema,
});

export const createOwnDeckSchema = newOwnSetSchema.extend({
  cards: z
    .array(cardInputSchema)
    .min(1, "Add at least one card.")
    .max(DECK_MAX_CARDS, `A deck can have ${DECK_MAX_CARDS} cards.`),
});

export const deckSchema = studySetSchema.extend({
  cardCount: z.number().int(),
  /** Cards worth reviewing now, new ones included. Any card can be reviewed at any time. */
  dueCount: z.number().int(),
});
export const deckListSchema = z.array(deckSchema);

export const flashcardSchema = z.object({
  id: idSchema,
  deckId: idSchema,
  front: z.string(),
  back: z.string(),
  difficulty: difficultySchema,
  origin: originSchema,
  schedule: z.object({
    dueAt: z.iso.datetime(),
    intervalDays: z.number(),
    ease: z.number(),
    /** Successful reviews in a row. */
    streak: z.number().int(),
  }),
  reviewCount: z.number().int(),
  missedCount: z.number().int(),
  oftenMissed: z.boolean(),
});
export const flashcardListSchema = z.array(flashcardSchema);

export const deckDetailSchema = deckSchema.extend({ cards: flashcardListSchema });

/** The id comes from the client, so sending the same review twice records it once. */
export const reviewSchema = z.object({ id: idSchema, rating: z.enum(reviewRatings), timeZone: timeZoneSchema });

export type CreateDeck = z.infer<typeof createDeckSchema>;
export type CardInput = z.infer<typeof cardInputSchema>;
export type CreateOwnDeck = z.infer<typeof createOwnDeckSchema>;
export type Deck = z.infer<typeof deckSchema>;
export type DeckDetail = z.infer<typeof deckDetailSchema>;
export type Flashcard = z.infer<typeof flashcardSchema>;
export type Review = z.infer<typeof reviewSchema>;
