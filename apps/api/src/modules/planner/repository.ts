import { type Calendar, type PlanTask, type Schedule, SCHEDULE_COLORS, type TaskInput } from "@budlearn/contracts";
import { and, asc, eq, exists, gte, isNull, lte, max, type SQL, sql } from "drizzle-orm";
import type { Database, Transaction } from "../../infra/db/client.ts";
import { flashcard, quizAttempt, studySchedule, studySet, studyTask, subject, topic, user } from "../../infra/db/schema.ts";
import { toTopicRef } from "../subjects/index.ts";

export type NewTask = TaskInput & { reason: string; byAi: boolean };
export interface AiRequest {
  goal: string;
  minutesPerDay: number;
}
interface NewSchedule {
  title: string;
  startDate: string;
  endDate: string;
  request: AiRequest | null;
}
type ScheduleRow = typeof studySchedule.$inferSelect;

const requestOf = ({ goal, minutesPerDay }: Pick<ScheduleRow, "goal" | "minutesPerDay">): AiRequest | null =>
  minutesPerDay === null ? null : { goal: goal ?? "", minutesPerDay };

/** The first color nobody has. Once all are taken, the one whose last schedule ended longest ago. */
export function pickColor(existing: Pick<ScheduleRow, "color" | "endDate">[]): number {
  const lastUsed = new Map<number, string>();
  for (const { color, endDate } of existing) {
    if (endDate > (lastUsed.get(color) ?? "")) lastUsed.set(color, endDate);
  }
  const colors = Array.from({ length: SCHEDULE_COLORS }, (_, color) => color);
  return colors.reduce((best, color) => ((lastUsed.get(color) ?? "") < (lastUsed.get(best) ?? "") ? color : best), 0);
}

export function createPlannerRepository(db: Database) {
  const ownsSchedule = (userId: string, id: string) => and(eq(studySchedule.id, id), eq(studySchedule.userId, userId));

  async function selectTasks(userId: string, which: SQL | undefined): Promise<(PlanTask & { byAi: boolean })[]> {
    const rows = await db
      .select({
        id: studyTask.id,
        scheduleId: studyTask.scheduleId,
        date: studyTask.date,
        time: studyTask.time,
        activity: studyTask.activity,
        focus: studyTask.focus,
        reason: studyTask.reason,
        minutes: studyTask.minutes,
        byAi: studyTask.byAi,
        completedAt: studyTask.completedAt,
        topicId: topic.id,
        topicName: topic.name,
        subjectName: subject.name,
      })
      .from(studyTask)
      .leftJoin(topic, eq(topic.id, studyTask.topicId))
      .leftJoin(subject, eq(subject.id, topic.subjectId))
      .where(and(eq(studyTask.userId, userId), which))
      // Steps without a time come after those with one.
      .orderBy(asc(studyTask.date), asc(studyTask.time), asc(studyTask.position), asc(studyTask.id));
    return rows.map(({ completedAt, topicId, topicName, subjectName, ...task }) => ({
      ...task,
      topic: toTopicRef({ topicId, topicName, subjectName }),
      done: completedAt !== null,
    }));
  }

  async function lastQuizAt(userId: string): Promise<Date | null> {
    const [row] = await db.select({ at: max(quizAttempt.completedAt) }).from(quizAttempt).where(eq(quizAttempt.userId, userId));
    return row?.at ?? null;
  }

  return {
    async calendar(userId: string, from: string, to: string, today: string): Promise<Omit<Calendar, "notes">> {
      const [rows, tasks, quizAt] = await Promise.all([
        db
          .select({
            schedule: studySchedule,
            taskCount: sql<number>`count(${studyTask.id})::int`,
            doneCount: sql<number>`count(${studyTask.completedAt})::int`,
            missedCount: sql<number>`(count(*) filter (where ${studyTask.byAi} and ${studyTask.completedAt} is null and ${studyTask.date} < ${today}))::int`,
          })
          .from(studySchedule)
          .leftJoin(studyTask, eq(studyTask.scheduleId, studySchedule.id))
          .where(and(eq(studySchedule.userId, userId), lte(studySchedule.startDate, to), gte(studySchedule.endDate, from)))
          .groupBy(studySchedule.id)
          .orderBy(asc(studySchedule.startDate), asc(studySchedule.createdAt)),
        selectTasks(userId, and(gte(studyTask.date, from), lte(studyTask.date, to))),
        lastQuizAt(userId),
      ]);
      const outdated = ({ endDate, madeAt }: ScheduleRow, missedCount: number): Schedule["outdated"] => {
        if (!madeAt || endDate < today) return null;
        return missedCount > 0 ? "missed" : quizAt && quizAt > madeAt ? "progress" : null;
      };
      return {
        schedules: rows.map(({ schedule, taskCount, doneCount, missedCount }) => ({
          id: schedule.id,
          title: schedule.title,
          startDate: schedule.startDate,
          endDate: schedule.endDate,
          color: schedule.color,
          request: requestOf(schedule),
          taskCount,
          doneCount,
          outdated: outdated(schedule, missedCount),
        })),
        tasks,
      };
    },

    async find(userId: string, id: string) {
      const [row] = await db.select().from(studySchedule).where(ownsSchedule(userId, id));
      return row ? { ...row, request: requestOf(row) } : null;
    },

    tasksOf: (userId: string, scheduleId: string) => selectTasks(userId, eq(studyTask.scheduleId, scheduleId)),
    unfinished: (userId: string) => selectTasks(userId, isNull(studyTask.completedAt)),

    async create(userId: string, { request, ...schedule }: NewSchedule, tasks: NewTask[]): Promise<string> {
      return db.transaction(async (tx) => {
        // Locked, so two schedules made at once can't take the same color.
        await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).for("update");
        const existing = await tx
          .select({ color: studySchedule.color, endDate: studySchedule.endDate })
          .from(studySchedule)
          .where(eq(studySchedule.userId, userId));
        const [created] = await tx
          .insert(studySchedule)
          .values({ ...schedule, ...request, userId, color: pickColor(existing), madeAt: request && new Date() })
          .returning({ id: studySchedule.id });
        if (!created) throw new Error("The schedule could not be saved.");
        if (tasks.length > 0) {
          await tx
            .insert(studyTask)
            .values(tasks.map((task, position) => ({ ...task, userId, position, scheduleId: created.id })));
        }
        return created.id;
      });
    },

    /** Replaces the unfinished steps AI wrote. What is done, or the student's own, stays. */
    async replan(userId: string, id: string, tasks: NewTask[]): Promise<void> {
      await db.transaction(async (tx) => {
        // Also locks the schedule, so two requests at once can't leave both their steps behind.
        const found = await tx
          .update(studySchedule)
          .set({ madeAt: new Date() })
          .where(ownsSchedule(userId, id))
          .returning({ id: studySchedule.id });
        if (found.length === 0) return;
        await tx.delete(studyTask).where(and(eq(studyTask.scheduleId, id), eq(studyTask.byAi, true), isNull(studyTask.completedAt)));
        if (tasks.length > 0) {
          await tx.insert(studyTask).values(tasks.map((task, position) => ({ ...task, userId, position, scheduleId: id })));
        }
      });
    },

    async delete(userId: string, id: string): Promise<boolean> {
      return (await db.delete(studySchedule).where(ownsSchedule(userId, id)).returning({ id: studySchedule.id })).length > 0;
    },

    async addTask(userId: string, scheduleId: string, task: TaskInput): Promise<void> {
      const position = await db.$count(studyTask, eq(studyTask.scheduleId, scheduleId));
      await db.insert(studyTask).values({ ...task, userId, scheduleId, position, reason: "", byAi: false });
    },

    /** An edited step counts as the student's own, so planning again leaves it alone. False when it isn't theirs, or the day is outside its schedule. */
    async editTask(userId: string, id: string, task: TaskInput): Promise<boolean> {
      const inSchedule = db
        .select({ id: studySchedule.id })
        .from(studySchedule)
        .where(
          and(
            eq(studySchedule.id, studyTask.scheduleId),
            lte(studySchedule.startDate, task.date),
            gte(studySchedule.endDate, task.date),
          ),
        );
      const rows = await db
        .update(studyTask)
        .set({ ...task, reason: "", byAi: false })
        .where(and(eq(studyTask.id, id), eq(studyTask.userId, userId), exists(inSchedule)))
        .returning({ id: studyTask.id });
      return rows.length > 0;
    },

    /** `onSaved` is part of saving it, so both happen or neither does. */
    async setDone(userId: string, id: string, done: boolean, onSaved: (tx: Transaction) => Promise<void>): Promise<boolean> {
      return db.transaction(async (tx) => {
        const rows = await tx
          .update(studyTask)
          .set({ completedAt: done ? new Date() : null })
          .where(and(eq(studyTask.id, id), eq(studyTask.userId, userId)))
          .returning({ id: studyTask.id });
        if (rows.length === 0) return false;
        await onSaved(tx);
        return true;
      });
    },

    async deleteTask(userId: string, id: string): Promise<boolean> {
      const rows = await db
        .delete(studyTask)
        .where(and(eq(studyTask.id, id), eq(studyTask.userId, userId)))
        .returning({ id: studyTask.id });
      return rows.length > 0;
    },

    async cardDueDates(userId: string): Promise<Date[]> {
      const rows = await db
        .select({ dueAt: flashcard.dueAt })
        .from(flashcard)
        .innerJoin(studySet, eq(studySet.id, flashcard.setId))
        .where(eq(studySet.userId, userId));
      return rows.map(({ dueAt }) => dueAt);
    },
  };
}

export type PlannerRepository = ReturnType<typeof createPlannerRepository>;
