import type { PlanSettings, PlanTask } from "@budlearn/contracts";
import { and, asc, eq, gte, isNull, max, or, type SQL } from "drizzle-orm";
import type { Database } from "../../infra/db/client.ts";
import { flashcard, quizAttempt, studyPlan, studySet, studyTask, subject, topic } from "../../infra/db/schema.ts";
import { toTopicRef } from "../study/repository.ts";

export type NewTask = Pick<
  typeof studyTask.$inferInsert,
  "date" | "activity" | "focus" | "reason" | "minutes" | "topicId"
>;

export function createPlannerRepository(db: Database) {
  async function select(userId: string, which: SQL | undefined): Promise<PlanTask[]> {
    const rows = await db
      .select({
        id: studyTask.id,
        date: studyTask.date,
        activity: studyTask.activity,
        focus: studyTask.focus,
        reason: studyTask.reason,
        minutes: studyTask.minutes,
        completedAt: studyTask.completedAt,
        topicId: topic.id,
        topicName: topic.name,
        subjectName: subject.name,
      })
      .from(studyTask)
      .leftJoin(topic, eq(topic.id, studyTask.topicId))
      .leftJoin(subject, eq(subject.id, topic.subjectId))
      .where(and(eq(studyTask.userId, userId), which))
      .orderBy(asc(studyTask.date), asc(studyTask.position));
    return rows.map(({ completedAt, topicId, topicName, subjectName, ...task }) => ({
      ...task,
      topic: toTopicRef({ topicId, topicName, subjectName }),
      done: completedAt !== null,
    }));
  }

  return {
    async findPlan(userId: string): Promise<{ settings: PlanSettings; madeAt: Date } | null> {
      const [plan] = await db.select().from(studyPlan).where(eq(studyPlan.userId, userId));
      if (!plan) return null;
      const { goal, minutesPerDay, weekdays, madeAt } = plan;
      return { settings: { goal, minutesPerDay: minutesPerDay as PlanSettings["minutesPerDay"], weekdays }, madeAt };
    },

    /** Tasks from a day on, plus unfinished ones from before it. */
    tasks: (userId: string, from: string) => select(userId, or(gte(studyTask.date, from), isNull(studyTask.completedAt))),

    unfinished: (userId: string) => select(userId, isNull(studyTask.completedAt)),

    /** Replaces everything unfinished. Finished tasks stay, since they really happened. */
    async save(userId: string, settings: PlanSettings, tasks: NewTask[]): Promise<void> {
      await db.transaction(async (tx) => {
        const plan = { ...settings, madeAt: new Date() };
        // Also locks the plan, so two requests at once can't leave both their tasks behind.
        await tx
          .insert(studyPlan)
          .values({ userId, ...plan })
          .onConflictDoUpdate({ target: studyPlan.userId, set: plan });
        await tx.delete(studyTask).where(and(eq(studyTask.userId, userId), isNull(studyTask.completedAt)));
        if (tasks.length > 0) await tx.insert(studyTask).values(tasks.map((task, position) => ({ ...task, userId, position })));
      });
    },

    async setDone(userId: string, id: string, done: boolean): Promise<boolean> {
      const rows = await db
        .update(studyTask)
        .set({ completedAt: done ? new Date() : null })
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

    async lastQuizAt(userId: string): Promise<Date | null> {
      const [row] = await db
        .select({ at: max(quizAttempt.completedAt) })
        .from(quizAttempt)
        .where(eq(quizAttempt.userId, userId));
      return row?.at ?? null;
    },
  };
}

export type PlannerRepository = ReturnType<typeof createPlannerRepository>;
