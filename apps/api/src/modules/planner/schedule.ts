import { type PlanSettings, PLAN_DAYS } from "@budlearn/contracts";
import { addDays, weekdayOf } from "../progress/days.ts";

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
  settings: PlanSettings;
  today: string;
  /** Minutes of today's plan that are already done. */
  minutesDoneToday: number;
  /** The day each flashcard is due. */
  cardDays: string[];
}

/** Sets aside time for flashcards on the days they come due, and at most half of a day. */
export function planStudyDays({ settings, today, minutesDoneToday, cardDays }: ScheduleInput): StudyDay[] {
  const { minutesPerDay, weekdays } = settings;
  let counted = 0;
  return Array.from({ length: PLAN_DAYS }, (_, index) => addDays(today, index))
    .filter((date) => weekdays.includes(weekdayOf(date)))
    .flatMap((date) => {
      const available = minutesPerDay - (date === today ? minutesDoneToday : 0);
      if (available < MIN_TASK_MINUTES) return [];
      const dueByThen = cardDays.filter((day) => day <= date).length;
      const dueCards = dueByThen - counted;
      counted = dueByThen;
      const wanted = Math.max(MIN_TASK_MINUTES, Math.ceil(dueCards / CARDS_PER_MINUTE));
      const reviewMinutes = dueCards > 0 ? Math.min(wanted, Math.max(MIN_TASK_MINUTES, Math.floor(available / 2))) : 0;
      return [{ date, dueCards, reviewMinutes, freeMinutes: available - reviewMinutes }];
    });
}
