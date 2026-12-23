export const reviewRatings = ["again", "hard", "good", "easy"] as const;
export type ReviewRating = (typeof reviewRatings)[number];

export interface CardSchedule {
  /** Zero until the card has been remembered once. */
  intervalDays: number;
  /** How fast the gaps grow. */
  ease: number;
  /** Successful reviews in a row. */
  streak: number;
}

export const NEW_CARD: CardSchedule = { intervalDays: 0, ease: 2.5, streak: 0 };

const MIN_EASE = 1.3;
const MAX_EASE = 3;
const MAX_INTERVAL_DAYS = 365;
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const FORGOTTEN_DELAY_MS = 10 * MINUTE_MS;
/** A card due "tomorrow" is ready a little early, so a morning session can include last night's cards. */
const HEAD_START_MS = 8 * HOUR_MS;

/**
 * Spaced repetition based on SM-2: each time a card is remembered the gap before the next review grows, and
 * forgetting it starts over. The API decides with this; clients use it to show what each choice will do.
 */
export function nextSchedule({ intervalDays, ease, streak }: CardSchedule, rating: ReviewRating): CardSchedule {
  const withEase = (change: number) => Math.min(MAX_EASE, Math.max(MIN_EASE, ease + change));
  const days = (value: number) => Math.min(MAX_INTERVAL_DAYS, Math.max(1, Math.round(value)));
  const good = streak === 0 ? 1 : streak === 1 ? 3 : intervalDays * ease;
  switch (rating) {
    case "again":
      return { intervalDays: 0, ease: withEase(-0.2), streak: 0 };
    case "hard":
      return { intervalDays: days(intervalDays * 1.2), ease: withEase(-0.15), streak: streak + 1 };
    case "good":
      return { intervalDays: days(good), ease, streak: streak + 1 };
    case "easy":
      return {
        intervalDays: days(streak === 0 ? 4 : Math.max(good * 1.3, good + 1)),
        ease: withEase(0.15),
        streak: streak + 1,
      };
  }
}

export function dueAfter({ intervalDays }: CardSchedule, now: Date): Date {
  const delay = intervalDays === 0 ? FORGOTTEN_DELAY_MS : intervalDays * 24 * HOUR_MS - HEAD_START_MS;
  return new Date(now.getTime() + delay);
}
