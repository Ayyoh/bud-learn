import { z } from "zod";
import { daysBetween } from "./days.ts";
import { idSchema } from "./ids.ts";
import { daySchema, timeZoneSchema } from "./progress.ts";
import { topicRefSchema } from "./study.ts";

export const DAILY_MINUTES = [15, 30, 45, 60, 90, 120] as const;
export const SCHEDULE_MAX_DAYS = 31;
/** AI writes a whole schedule in one reply, which can only be so long. */
export const AI_SCHEDULE_MAX_DAYS = 14;
export const SCHEDULE_MAX_TASKS = 100;
/** Each schedule gets a color no other one has, while any are left. */
export const SCHEDULE_COLORS = 12;

/** A time of day where the student is, such as 15:30. */
export const timeOfDaySchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a time.");

export const planActivities = ["learn", "quiz", "review", "study"] as const;

export const taskInputSchema = z.object({
  date: daySchema,
  time: timeOfDaySchema.nullable(),
  /** "study" is anything that happens outside BudLearn, such as reading a chapter. */
  activity: z.enum(planActivities),
  /** What to work on, such as "factoring simple quadratics". */
  focus: z.string().trim().min(1, "Say what to study.").max(120, "Use 120 characters or fewer."),
  minutes: z.number("Enter the minutes.").int("Use whole minutes.").min(5, "Use at least 5 minutes.").max(480, "Use 480 minutes or fewer."),
  topicId: idSchema.nullable(),
});

export const planTaskSchema = taskInputSchema.omit({ topicId: true }).extend({
  id: idSchema,
  scheduleId: idSchema,
  focus: z.string(),
  /** Why AI put it in the plan, from the student's records. Empty for the student's own steps. */
  reason: z.string(),
  topic: topicRefSchema.nullable(),
  done: z.boolean(),
});

const range = { startDate: daySchema, endDate: daySchema };
const lengthOf = ({ startDate, endDate }: { startDate: string; endDate: string }) => daysBetween(startDate, endDate).length;

const aiScheduleSchema = z
  .object({
    by: z.literal("ai"),
    ...range,
    goal: z.string().trim().max(300, "Use 300 characters or fewer."),
    minutesPerDay: z.literal(DAILY_MINUTES),
    timeZone: timeZoneSchema,
  })
  .refine((schedule) => lengthOf(schedule) > 0, "The last day can't be before the first.")
  .refine((schedule) => lengthOf(schedule) <= AI_SCHEDULE_MAX_DAYS, `AI can plan up to ${AI_SCHEDULE_MAX_DAYS} days at a time.`);

const ownScheduleSchema = z
  .object({
    by: z.literal("own"),
    ...range,
    title: z.string().trim().min(1, "Enter a title.").max(80, "Use 80 characters or fewer."),
    tasks: z.array(taskInputSchema).max(SCHEDULE_MAX_TASKS, `Use at most ${SCHEDULE_MAX_TASKS} steps.`),
  })
  .refine((schedule) => lengthOf(schedule) > 0, "The last day can't be before the first.")
  .refine((schedule) => lengthOf(schedule) <= SCHEDULE_MAX_DAYS, `A schedule can cover up to ${SCHEDULE_MAX_DAYS} days.`)
  .refine(
    ({ startDate, endDate, tasks }) => tasks.every(({ date }) => date >= startDate && date <= endDate),
    "Every step must be on one of the schedule's days.",
  );

export const createScheduleSchema = z.discriminatedUnion("by", [aiScheduleSchema, ownScheduleSchema]);

export const scheduleSchema = z.object({
  id: idSchema,
  title: z.string(),
  ...range,
  /** Position in the list of schedule colors. */
  color: z.number().int().min(0).max(SCHEDULE_COLORS - 1),
  /** What AI planned it from. Null for one the student made. */
  request: z.object({ goal: z.string(), minutesPerDay: z.number().int() }).nullable(),
  taskCount: z.number().int(),
  doneCount: z.number().int(),
  /** Why AI could plan the rest of it again. */
  outdated: z.enum(["missed", "progress"]).nullable(),
});

/** A sticky note on a day. With a time, it is also a reminder. */
export const noteInputSchema = z.object({
  date: daySchema,
  text: z.string().trim().min(1, "Write something first.").max(500, "Use 500 characters or fewer."),
  time: timeOfDaySchema.nullable(),
});
export const noteSchema = noteInputSchema.extend({
  id: idSchema,
  text: z.string(),
  /** The student has seen the reminder. */
  dismissed: z.boolean(),
});
export const noteListSchema = z.array(noteSchema);

export const calendarSchema = z.object({
  /** Every schedule with a day in the range, earliest first. */
  schedules: z.array(scheduleSchema),
  tasks: z.array(planTaskSchema),
  notes: noteListSchema,
});

export const updateTaskSchema = z.object({ done: z.boolean(), timeZone: timeZoneSchema });
export const replanSchema = z.object({ timeZone: timeZoneSchema });

export type PlanActivity = (typeof planActivities)[number];
export type TaskInput = z.infer<typeof taskInputSchema>;
export type PlanTask = z.infer<typeof planTaskSchema>;
export type CreateSchedule = z.infer<typeof createScheduleSchema>;
export type Schedule = z.infer<typeof scheduleSchema>;
export type NoteInput = z.infer<typeof noteInputSchema>;
export type Note = z.infer<typeof noteSchema>;
export type Calendar = z.infer<typeof calendarSchema>;
