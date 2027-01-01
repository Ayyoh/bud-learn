import { type CreateSchedule, daysBetween, SCHEDULE_MAX_TASKS, type TaskInput, type TopicProgress, XP } from "@budlearn/contracts";
import { describeAiError } from "../../ai/errors.ts";
import type { ConfiguredModel } from "../../ai/models.ts";
import { dayIn } from "../../core/days.ts";
import { AppError, notFound } from "../../core/errors.ts";
import type { ProgressService } from "../progress/index.ts";
import type { RewardService } from "../rewards/index.ts";
import type { SubjectRepository } from "../subjects/index.ts";
import type { AiRequest, NewTask, PlannerRepository } from "./repository.ts";
import { MIN_TASK_MINUTES, planStudyDays, type StudyDay } from "./schedule.ts";
import { type PlannedTask, writePlan } from "./writer.ts";

interface PlannerDependencies {
  plans: PlannerRepository;
  progress: ProgressService;
  subjects: SubjectRepository;
  rewards: RewardService;
  model: ConfiguredModel;
}

const invalid = (message: string) => new AppError("bad_request", message);
const unknownTopic = () => invalid("Choose one of your own topics.");

interface AiPlanInput extends AiRequest {
  startDate: string;
  endDate: string;
  timeZone: string;
  /** Set when planning an existing schedule again. */
  scheduleId?: string;
}

/** Written here rather than by the model, so it can only state what was recorded. */
function reasonFor(topic: PlannedTask["topic"]): string {
  if ("name" in topic) return "New topic for your goal";
  if (topic.score !== null) return `You're at ${topic.score}% on this topic`;
  return topic.answered + topic.cardsReviewed > 0 ? "Not enough results yet to tell how well you know it" : "Not tested yet";
}

export function createPlannerService({ plans, progress, subjects, rewards, model }: PlannerDependencies) {
  async function writeTasks(userId: string, goal: string, days: StudyDay[], topics: TopicProgress[]) {
    const free = days.filter(({ freeMinutes }) => freeMinutes >= MIN_TASK_MINUTES);
    const written =
      free.length > 0 && (topics.length > 0 || goal) ? await writePlan(model, { goal, days: free, topics }) : { title: "", tasks: [] };
    const tasks: NewTask[] = [];
    for (const { date, dueCards, reviewMinutes } of days) {
      const base = { date, time: null, byAi: true };
      if (reviewMinutes > 0) {
        const focus = dueCards === 1 ? "1 flashcard" : `${dueCards} flashcards`;
        const reason = "Best remembered if you see them again now";
        tasks.push({ ...base, activity: "review", focus, reason, minutes: reviewMinutes, topicId: null });
      }
      for (const task of written.tasks) {
        if (task.date !== date) continue;
        const { topic, activity, focus, minutes } = task;
        const topicId = "name" in topic ? await subjects.findOrCreateTopic(userId, topic.subject, topic.name) : topic.topic.id;
        tasks.push({ ...base, activity, focus, minutes, topicId, reason: reasonFor(topic) });
      }
    }
    return { title: written.title || "Flashcard review", tasks };
  }

  async function planWithAi(userId: string, input: AiPlanInput) {
    const { startDate, endDate, goal, minutesPerDay, timeZone, scheduleId } = input;
    const dayOf = dayIn(timeZone);
    const today = dayOf(new Date());
    const dates = daysBetween(startDate > today ? startDate : today, endDate);
    if (dates.length === 0) throw invalid("Choose today or a later day.");
    const [topics, dueDates, unfinished, current] = await Promise.all([
      progress.topics(userId),
      plans.cardDueDates(userId),
      plans.unfinished(userId),
      scheduleId ? plans.tasksOf(userId, scheduleId) : [],
    ]);
    if (topics.length === 0 && dueDates.length === 0 && !goal) {
      throw invalid("Enter a goal, or add a topic to study first.");
    }

    const minutesUsed = new Map<string, number>();
    for (const { date, minutes, done, byAi } of current) {
      if (done || !byAi) minutesUsed.set(date, (minutesUsed.get(date) ?? 0) + minutes);
    }
    const reviewedThrough = unfinished
      .filter(({ activity, date, byAi, ...task }) => byAi && activity === "review" && date >= today && task.scheduleId !== scheduleId)
      .reduce<string | null>((latest, { date }) => (latest && latest > date ? latest : date), null);
    const days = planStudyDays({ dates, minutesPerDay, minutesUsed, reviewedThrough, cardDays: dueDates.map(dayOf) });
    if (days.length === 0) throw invalid("Those days are already full.");
    try {
      return await writeTasks(userId, goal, days, topics);
    } catch (error) {
      console.error("Making a study plan failed:", error instanceof Error ? error.message : error);
      throw new AppError("internal_error", describeAiError(error, "Your schedule couldn't be made. Try again."));
    }
  }

  const ownsTopics = async (userId: string, tasks: TaskInput[]) => {
    const ids = new Set(tasks.flatMap(({ topicId }) => (topicId ? [topicId] : [])));
    return (await Promise.all([...ids].map((id) => subjects.ownsTopic(userId, id)))).every(Boolean);
  };

  return {
    /** The next unfinished steps, for the tutor. */
    async upcoming(userId: string, count: number) {
      return (await plans.unfinished(userId)).slice(0, count);
    },

    async create(userId: string, input: CreateSchedule): Promise<{ id: string }> {
      const { startDate, endDate } = input;
      if (input.by === "own") {
        if (!(await ownsTopics(userId, input.tasks))) throw unknownTopic();
        const tasks = input.tasks.map((task) => ({ ...task, reason: "", byAi: false }));
        return { id: await plans.create(userId, { title: input.title, startDate, endDate, request: null }, tasks) };
      }
      const { goal, minutesPerDay } = input;
      const { title, tasks } = await planWithAi(userId, input);
      return { id: await plans.create(userId, { title, startDate, endDate, request: { goal, minutesPerDay } }, tasks) };
    },

    /** Plans what is left of a schedule again from the latest results. It stays as it was if this fails. */
    async replan(userId: string, id: string, timeZone: string): Promise<{ id: string }> {
      const schedule = await plans.find(userId, id);
      if (!schedule?.request) throw notFound();
      const { startDate, endDate, request } = schedule;
      const { tasks } = await planWithAi(userId, { ...request, startDate, endDate, timeZone, scheduleId: id });
      await plans.replan(userId, id, tasks);
      return { id };
    },

    async addTask(userId: string, scheduleId: string, task: TaskInput): Promise<{ id: string }> {
      const [schedule, existing] = await Promise.all([plans.find(userId, scheduleId), plans.tasksOf(userId, scheduleId)]);
      if (!schedule) throw notFound();
      if (task.date < schedule.startDate || task.date > schedule.endDate) throw invalid("Choose one of the schedule's days.");
      if (existing.length >= SCHEDULE_MAX_TASKS) throw invalid("This schedule can't hold any more steps.");
      if (!(await ownsTopics(userId, [task]))) throw unknownTopic();
      await plans.addTask(userId, scheduleId, task);
      return { id: scheduleId };
    },

    async editTask(userId: string, id: string, task: TaskInput): Promise<{ id: string }> {
      if (!(await ownsTopics(userId, [task]))) throw unknownTopic();
      if (!(await plans.editTask(userId, id, task))) throw notFound();
      return { id };
    },

    /** Unticking a step keeps what it earned, and ticking it again earns nothing more. */
    async setDone(userId: string, id: string, done: boolean, timeZone: string): Promise<void> {
      const found = await plans.setDone(userId, id, done, async (tx) => {
        if (done) await rewards.award(tx, userId, timeZone, [{ kind: "task", id, xp: XP.task, counts: "tasks" }]);
      });
      if (!found) throw notFound();
    },
  };
}

export type PlannerService = ReturnType<typeof createPlannerService>;
