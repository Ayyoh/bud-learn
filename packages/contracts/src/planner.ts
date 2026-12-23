import { z } from "zod";
import { idSchema } from "./ids.ts";
import { daySchema, timeZoneSchema } from "./progress.ts";
import { topicRefSchema } from "./study.ts";

export const PLAN_DAYS = 7;
export const DAILY_MINUTES = [15, 30, 45, 60, 90, 120] as const;

export const planSettingsSchema = z.object({
  goal: z.string().trim().max(300, "Use 300 characters or fewer."),
  minutesPerDay: z.literal(DAILY_MINUTES),
  /** Days of the week to study on, where 0 is Sunday. */
  weekdays: z
    .array(z.number().int().min(0).max(6))
    .min(1, "Choose at least one day.")
    .max(7)
    .refine((days) => new Set(days).size === days.length, "Choose each day once."),
});

export const makePlanSchema = planSettingsSchema.extend({ timeZone: timeZoneSchema });

export const planActivities = ["learn", "quiz", "review"] as const;

export const planTaskSchema = z.object({
  id: idSchema,
  date: daySchema,
  activity: z.enum(planActivities),
  /** What to work on, such as "factoring simple quadratics". */
  focus: z.string(),
  /** Why it is in the plan, from the student's records. */
  reason: z.string(),
  minutes: z.number().int(),
  topic: topicRefSchema.nullable(),
  done: z.boolean(),
});

export const planSchema = z.object({
  settings: planSettingsSchema,
  today: daySchema,
  /** From today on, plus anything unfinished from before. Earliest first. */
  tasks: z.array(planTaskSchema),
  /** Why the plan could use an update. */
  outdated: z.enum(["finished", "missed", "progress"]).nullable(),
});

export const updateTaskSchema = z.object({ done: z.boolean() });

export type PlanSettings = z.infer<typeof planSettingsSchema>;
export type MakePlan = z.infer<typeof makePlanSchema>;
export type PlanActivity = (typeof planActivities)[number];
export type PlanTask = z.infer<typeof planTaskSchema>;
export type Plan = z.infer<typeof planSchema>;
