import { z } from "zod";
import { idSchema } from "./ids.ts";
import { topicRefSchema } from "./study.ts";

/** A calendar day where the student is, such as 2026-01-31. */
export const daySchema = z.iso.date();

/** Days start and end at different moments around the world, so the student's device says where it is. */
export const timeZoneSchema = z
  .string()
  .max(64)
  .refine((timeZone) => {
    try {
      return Boolean(new Intl.DateTimeFormat("en", { timeZone }));
    } catch {
      return false;
    }
  }, "Unknown time zone.");

export const PROGRESS_DAYS = 28;

const total = z.number().int();

export const topicProgressSchema = z.object({
  topic: topicRefSchema,
  /** Percent, worked out from quiz answers and flashcard reviews. Null until there are enough of them to say. */
  score: total.nullable(),
  /** Different quiz questions answered lately. */
  answered: total,
  cardsReviewed: total,
  /** Ideas behind the questions the student last got wrong. */
  concepts: z.array(z.string()),
});

export const progressSchema = z.object({
  /** The last days, oldest first and ending today. */
  days: z.array(z.object({ date: daySchema, answers: total, reviews: total, messages: total })),
  completedTasks: total,
  /** Weakest first, then those without a score. */
  topics: z.array(topicProgressSchema),
  /** Ideas missed more than once and not answered right since. */
  misunderstood: z.array(z.object({ topic: topicRefSchema, concept: z.string(), missed: total, answered: total })),
  missedCards: z.array(
    z.object({ id: idSchema, deckId: idSchema, front: z.string(), missedCount: total, reviewCount: total }),
  ),
});

export type MasteryLevel = "weak" | "fair" | "strong";
export const masteryLevel = (score: number): MasteryLevel => (score < 70 ? "weak" : score < 85 ? "fair" : "strong");

export type TopicProgress = z.infer<typeof topicProgressSchema>;
export type Progress = z.infer<typeof progressSchema>;
