import { z } from "zod";
import { idSchema } from "./ids.ts";
import { reviewRatings } from "./schedule.ts";
import { difficultySchema, newStudySetSchema, originSchema, studySetSchema } from "./study.ts";

export const DECK_SIZES = [10, 20, 30] as const;

export const createDeckSchema = newStudySetSchema.extend({ count: z.literal(DECK_SIZES) });

export const deckSchema = studySetSchema.extend({
  cardCount: z.number().int(),
  /** Cards to review now, new ones included. */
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
export const reviewSchema = z.object({ id: idSchema, rating: z.enum(reviewRatings) });

export type CreateDeck = z.infer<typeof createDeckSchema>;
export type Deck = z.infer<typeof deckSchema>;
export type DeckDetail = z.infer<typeof deckDetailSchema>;
export type Flashcard = z.infer<typeof flashcardSchema>;
export type Review = z.infer<typeof reviewSchema>;
