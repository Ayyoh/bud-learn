import { z } from "zod";
import { battleRecordSchema } from "./battles.ts";
import { personSchema, relationSchema } from "./friends.ts";
import { daySchema } from "./progress.ts";
import { picturesSchema } from "./pictures.ts";
import { type AchievementKey, achievements } from "./rewards.ts";
import { lookSchema } from "./shop.ts";

// A student's profile as others see it, and who may see what. Name and look always show, so people can be recognized.

export const audiences = ["everyone", "friends", "me"] as const;
export type Audience = (typeof audiences)[number];
export const audienceSchema = z.enum(audiences);

export const privacySchema = z.object({
  level: audienceSchema,
  streak: audienceSchema,
  achievements: audienceSchema,
  subjects: audienceSchema,
  results: audienceSchema,
  battles: audienceSchema,
  coins: audienceSchema,
});
export type Privacy = z.infer<typeof privacySchema>;
export const DEFAULT_PRIVACY: Privacy = {
  level: "everyone",
  streak: "friends",
  achievements: "friends",
  subjects: "friends",
  results: "friends",
  battles: "friends",
  coins: "me",
};

export const MAX_PINS = 3;
const achievementKeySchema = z.enum(achievements.map(({ key }) => key) as AchievementKey[]);
export const pinsSchema = z.object({
  /** In the order they show. */
  pins: z
    .array(achievementKeySchema)
    .max(MAX_PINS, `Pin up to ${MAX_PINS} achievements.`)
    .refine((pins) => new Set(pins).size === pins.length, "Each achievement can be pinned once."),
});

/** About four months, which fits on a phone. */
export const ACTIVITY_WEEKS = 16;

const total = z.number().int();
const percent = z.number().int().nullable();

/** Each part is null when the person looking may not see it. */
export const profileCardSchema = z.object({
  name: z.string(),
  username: z.string(),
  joinedAt: z.iso.datetime(),
  look: lookSchema,
  pictures: picturesSchema,
  level: z.object({ xp: total }).nullable(),
  streak: z
    .object({
      current: total,
      best: total,
      /** Days in the last weeks on which something was earned, oldest first. */
      days: z.array(z.object({ date: daySchema, xp: total })),
    })
    .nullable(),
  achievements: z
    .object({
      pins: z.array(achievementKeySchema),
      unlocked: z.array(z.object({ key: achievementKeySchema, unlockedAt: z.iso.datetime() })),
    })
    .nullable(),
  /** Those with enough results to say how well they are known, best first. */
  subjects: z.array(z.object({ name: z.string(), score: total })).nullable(),
  results: z
    .object({
      quizzesTaken: total,
      averageScore: percent,
      bestScore: percent,
      cardsReviewed: total,
      rememberedPercent: percent,
      cardsKnown: total,
    })
    .nullable(),
  battles: battleRecordSchema.nullable(),
  /** Friends they have battled, those they battled most first. The numbers are how it went for the owner of the profile. */
  rivals: z
    .array(
      personSchema.extend({
        wins: total,
        losses: total,
        draws: total,
        /** The student who is looking. */
        isMe: z.boolean(),
      }),
    )
    .nullable(),
  coins: total.nullable(),
});
export type ProfileCard = z.infer<typeof profileCardSchema>;

/** The student and their friends by the XP of this week, the most first. */
export const weeklyRankingSchema = z.array(
  personSchema.extend({
    xp: total,
    /** The same for those with as much XP. */
    place: total,
    isMe: z.boolean(),
  }),
);
export type WeeklyRanking = z.infer<typeof weeklyRankingSchema>;

/** Someone's profile, as the student may see it. */
export const visitSchema = z.object({
  relation: relationSchema,
  /** Whether the student could send them a friend request now. */
  canAsk: z.boolean(),
  card: profileCardSchema,
});
export type Visit = z.infer<typeof visitSchema>;
