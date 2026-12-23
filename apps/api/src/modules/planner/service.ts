import type { MakePlan, Plan, TopicProgress } from "@budlearn/contracts";
import { describeAiError } from "../../ai/errors.ts";
import type { ConfiguredModel } from "../../ai/models.ts";
import { dayIn } from "../progress/days.ts";
import type { ProgressService } from "../progress/service.ts";
import type { SubjectRepository } from "../subjects/repository.ts";
import type { NewTask, PlannerRepository } from "./repository.ts";
import { MIN_TASK_MINUTES, planStudyDays, type StudyDay } from "./schedule.ts";
import { type PlannedTask, writePlan } from "./writer.ts";

interface PlannerDependencies {
  plans: PlannerRepository;
  progress: ProgressService;
  subjects: SubjectRepository;
  model: ConfiguredModel;
}

export type MakePlanResult = { plan: Plan } | { problem: "nothing-to-plan" } | { planError: string };

/** Written here rather than by the model, so it can only state what was recorded. */
function reasonFor(topic: PlannedTask["topic"]): string {
  if ("name" in topic) return "New topic for your goal";
  if (topic.score !== null) return `You're at ${topic.score}% on this topic`;
  return topic.answered + topic.cardsReviewed > 0 ? "Not enough results yet to tell how well you know it" : "Not tested yet";
}

export function createPlannerService({ plans, progress, subjects, model }: PlannerDependencies) {
  async function find(userId: string, timeZone: string): Promise<Plan | null> {
    const today = dayIn(timeZone)(new Date());
    const [plan, tasks, lastQuizAt] = await Promise.all([
      plans.findPlan(userId),
      plans.tasks(userId, today),
      plans.lastQuizAt(userId),
    ]);
    if (!plan) return null;
    const outdated = !tasks.some(({ date }) => date >= today)
      ? "finished"
      : tasks.some(({ date }) => date < today)
        ? "missed"
        : lastQuizAt && lastQuizAt > plan.madeAt
          ? "progress"
          : null;
    return { settings: plan.settings, today, tasks, outdated };
  }

  async function plannedTasks(userId: string, settings: MakePlan, days: StudyDay[], topics: TopicProgress[]) {
    const free = days.filter(({ freeMinutes }) => freeMinutes >= MIN_TASK_MINUTES);
    const planned =
      free.length > 0 && (topics.length > 0 || settings.goal) ? await writePlan(model, { settings, days: free, topics }) : [];
    const tasks: NewTask[] = [];
    for (const { date, dueCards, reviewMinutes } of days) {
      if (reviewMinutes > 0) {
        const cards = dueCards === 1 ? "1 flashcard" : `${dueCards} flashcards`;
        tasks.push({ date, activity: "review", focus: cards, reason: "Best remembered if you see them again now", minutes: reviewMinutes });
      }
      for (const task of planned) {
        if (task.date !== date) continue;
        const { topic, activity, focus, minutes } = task;
        const topicId = "name" in topic ? await subjects.findOrCreateTopic(userId, topic.subject, topic.name) : topic.topic.id;
        tasks.push({ date, activity, focus, minutes, topicId, reason: reasonFor(topic) });
      }
    }
    return tasks;
  }

  return {
    find,

    /** The next unfinished tasks, for the tutor. */
    async upcoming(userId: string, count: number) {
      return (await plans.unfinished(userId)).slice(0, count);
    },

    /** Plans the coming week from the student's goal, time and results. The old plan stays if this fails. */
    async make(userId: string, input: MakePlan): Promise<MakePlanResult> {
      const { timeZone, ...settings } = input;
      const dayOf = dayIn(timeZone);
      const today = dayOf(new Date());
      const [topics, dueDates, current] = await Promise.all([
        progress.topics(userId),
        plans.cardDueDates(userId),
        plans.tasks(userId, today),
      ]);
      if (topics.length === 0 && dueDates.length === 0 && !settings.goal) return { problem: "nothing-to-plan" };
      const minutesDoneToday = current
        .filter(({ date, done }) => done && date === today)
        .reduce((sum, { minutes }) => sum + minutes, 0);
      const days = planStudyDays({ settings, today, minutesDoneToday, cardDays: dueDates.map(dayOf) });

      let tasks: NewTask[];
      try {
        tasks = await plannedTasks(userId, input, days, topics);
      } catch (error) {
        console.error("Making a study plan failed:", error instanceof Error ? error.message : error);
        return { planError: describeAiError(error, "Your plan couldn't be made. Try again.") };
      }
      await plans.save(userId, settings, tasks);
      const plan = await find(userId, timeZone);
      if (!plan) throw new Error("The study plan could not be saved.");
      return { plan };
    },
  };
}

export type PlannerService = ReturnType<typeof createPlannerService>;
