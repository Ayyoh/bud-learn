export const MIN_TASK_MINUTES = 5;
const CARDS_PER_MINUTE = 3;

export interface StudyDay {
  date: string;
  /** Flashcards that come due since the study day before. */
  dueCards: number;
  reviewMinutes: number;
  /** What is left for learning and quizzes. */
  freeMinutes: number;
}

interface ScheduleInput {
  dates: string[];
  minutesPerDay: number;
  /** Minutes already taken on a day, by steps that are done or that the student added. */
  minutesUsed: Map<string, number>;
  /** The day each flashcard is due. */
  cardDays: string[];
  /** Another schedule already has a review of the cards due up to this day. */
  reviewedThrough: string | null;
}

/** Sets aside time for flashcards on the days they come due, and at most half of a day. */
export function planStudyDays(input: ScheduleInput): StudyDay[] {
  const { dates, minutesPerDay, minutesUsed, reviewedThrough } = input;
  const cardDays = input.cardDays.filter((day) => !reviewedThrough || day > reviewedThrough);
  let counted = 0;
  return dates.flatMap((date) => {
    const available = minutesPerDay - (minutesUsed.get(date) ?? 0);
    if (available < MIN_TASK_MINUTES) return [];
    const dueByThen = cardDays.filter((day) => day <= date).length;
    const dueCards = dueByThen - counted;
    counted = dueByThen;
    const wanted = Math.max(MIN_TASK_MINUTES, Math.ceil(dueCards / CARDS_PER_MINUTE));
    const reviewMinutes = dueCards > 0 ? Math.min(wanted, Math.max(MIN_TASK_MINUTES, Math.floor(available / 2))) : 0;
    return [{ date, dueCards, reviewMinutes, freeMinutes: available - reviewMinutes }];
  });
}
