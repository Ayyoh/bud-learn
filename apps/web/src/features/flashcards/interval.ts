import { type Flashcard, nextSchedule, type ReviewRating } from "@budlearn/contracts";

const DAYS_PER_MONTH = 30;

/** When a card would come back after this rating, such as "3 days". */
export function nextReviewLabel({ schedule }: Flashcard, rating: ReviewRating): string {
  const { intervalDays } = nextSchedule(schedule, rating);
  if (intervalDays === 0) return "Soon";
  if (intervalDays === 1) return "1 day";
  if (intervalDays < DAYS_PER_MONTH * 2) return `${intervalDays} days`;
  return `${Math.round(intervalDays / DAYS_PER_MONTH)} months`;
}
