import { addDays, type Progress, PROGRESS_DAYS, type TopicProgress } from "@budlearn/contracts";
import { dayIn } from "../../core/days.ts";
import type { QuizRepository, RecordedAnswer } from "../quizzes/index.ts";
import type { SubjectRepository } from "../subjects/index.ts";
import { findMisunderstood, measureSubjects, measureTopics } from "./mastery.ts";
import type { ProgressRepository } from "./repository.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

interface ProgressDependencies {
  progress: ProgressRepository;
  quizzes: QuizRepository;
  subjects: SubjectRepository;
}

/** Works everything out from saved answers, reviews and messages. No AI is involved, so no number is a guess. */
export function createProgressService({ progress, quizzes, subjects }: ProgressDependencies) {
  async function topicsAndCards(userId: string) {
    const [list, cards] = await Promise.all([subjects.list(userId), progress.reviewedCards(userId)]);
    return { cards, topics: list.flatMap(({ name, topics }) => topics.map((topic) => ({ ...topic, subjectName: name }))) };
  }
  async function measure(userId: string, answers: RecordedAnswer[]): Promise<TopicProgress[]> {
    const { topics, cards } = await topicsAndCards(userId);
    return measureTopics(topics, answers, cards);
  }

  return {
    topics: async (userId: string) => measure(userId, await quizzes.recentAnswers(userId)),

    /** Subjects the student has enough results in, best first. */
    async subjects(userId: string) {
      const [answers, { topics, cards }] = await Promise.all([quizzes.recentAnswers(userId), topicsAndCards(userId)]);
      return measureSubjects(topics, answers, cards);
    },

    async find(userId: string, timeZone: string, now = new Date()): Promise<Progress> {
      const dayOf = dayIn(timeZone);
      const today = dayOf(now);
      const days = Array.from({ length: PROGRESS_DAYS }, (_, index) => ({
        date: addDays(today, index - PROGRESS_DAYS + 1),
        answers: 0,
        reviews: 0,
        messages: 0,
      }));
      const byDate = new Map(days.map((day) => [day.date, day]));
      const [answers, activity, missedCards, completedTasks] = await Promise.all([
        quizzes.recentAnswers(userId),
        progress.activitySince(userId, new Date(now.getTime() - PROGRESS_DAYS * DAY_MS)),
        progress.missedCards(userId),
        progress.completedTasks(userId),
      ]);
      for (const { kind, at, count } of activity) {
        const day = byDate.get(dayOf(at));
        if (day) day[kind] += count;
      }
      return {
        days,
        completedTasks,
        topics: await measure(userId, answers),
        misunderstood: findMisunderstood(answers),
        missedCards,
      };
    },
  };
}

export type ProgressService = ReturnType<typeof createProgressService>;
