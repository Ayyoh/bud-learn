import { z } from "zod";
import { idSchema } from "./ids.ts";

const percent = z.number().int();
const total = z.number().int();

/** What a student has done so far, counted from their records. Null where there is nothing to work a score out from. */
export const statisticsSchema = z.object({
  subjects: z.array(
    z.object({
      id: idSchema,
      name: z.string(),
      topicCount: total,
      /** Average score of quizzes on the subject's topics. */
      averageScore: percent.nullable(),
    }),
  ),
  quizzes: z.object({
    count: total,
    attemptCount: total,
    averageScore: percent.nullable(),
    bestScore: percent.nullable(),
    /** The latest results, newest first. */
    recent: z.array(z.object({ attemptId: idSchema, title: z.string(), score: percent, completedAt: z.iso.datetime() })),
  }),
  flashcards: z.object({
    deckCount: total,
    cardCount: total,
    reviewCount: total,
    /** Share of reviews in which the card was remembered. */
    rememberedPercent: percent.nullable(),
    /** Cards remembered the last time they came up. */
    knownCount: total,
  }),
  documentCount: total,
  conversationCount: total,
});

export type Statistics = z.infer<typeof statisticsSchema>;
