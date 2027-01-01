import {
  createScheduleSchema,
  daySchema,
  daysBetween,
  replanSchema,
  taskInputSchema,
  updateTaskSchema,
} from "@budlearn/contracts";
import type { Context } from "hono";
import { dayIn } from "../../core/days.ts";
import { AppError } from "../../core/errors.ts";
import { orNotFound, parseBody, parseId, parseTimeZone } from "../../http/parse.ts";
import { createRouter } from "../../http/router.ts";
import type { NoteRepository } from "../notes/index.ts";
import type { PlannerRepository } from "./repository.ts";
import type { PlannerService } from "./service.ts";

/** Six weeks fill a month's page. */
const MAX_CALENDAR_DAYS = 42;

function parseRange(c: Context) {
  const [from, to] = [daySchema.safeParse(c.req.query("from")), daySchema.safeParse(c.req.query("to"))];
  const length = from.success && to.success ? daysBetween(from.data, to.data).length : 0;
  if (!from.success || !to.success || length < 1 || length > MAX_CALENDAR_DAYS) {
    throw new AppError("bad_request", "Those dates aren't valid.");
  }
  return { from: from.data, to: to.data };
}

export function createPlannerRoutes(
  planner: PlannerService,
  plans: PlannerRepository,
  notes: NoteRepository,
) {
  return createRouter()
    .get("/calendar", async (c) => {
      const { id } = c.get("user");
      const { from, to } = parseRange(c);
      const today = dayIn(parseTimeZone(c))(new Date());
      const [calendar, dayNotes] = await Promise.all([plans.calendar(id, from, to, today), notes.between(id, from, to)]);
      return c.json({ ...calendar, notes: dayNotes });
    })
    .post("/schedules", async (c) =>
      c.json(await planner.create(c.get("user").id, await parseBody(c, createScheduleSchema)), 201),
    )
    .post("/schedules/:id/replan", async (c) => {
      const { timeZone } = await parseBody(c, replanSchema);
      return c.json(await planner.replan(c.get("user").id, parseId(c), timeZone));
    })
    .delete("/schedules/:id", async (c) => {
      orNotFound(await plans.delete(c.get("user").id, parseId(c)));
      return c.json(null);
    })
    .post("/schedules/:id/tasks", async (c) =>
      c.json(await planner.addTask(c.get("user").id, parseId(c), await parseBody(c, taskInputSchema)), 201),
    )
    .put("/study-tasks/:id", async (c) =>
      c.json(await planner.editTask(c.get("user").id, parseId(c), await parseBody(c, taskInputSchema))),
    )
    .patch("/study-tasks/:id", async (c) => {
      const { done, timeZone } = await parseBody(c, updateTaskSchema);
      await planner.setDone(c.get("user").id, parseId(c), done, timeZone);
      return c.json(null);
    })
    .delete("/study-tasks/:id", async (c) => {
      orNotFound(await plans.deleteTask(c.get("user").id, parseId(c)));
      return c.json(null);
    });
}
