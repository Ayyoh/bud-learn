import {
  createScheduleSchema,
  daySchema,
  daysBetween,
  replanSchema,
  taskInputSchema,
  updateTaskSchema,
} from "@budlearn/contracts";
import { type Context, Hono, type MiddlewareHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import { errorResponse } from "../../http/errors.ts";
import { orNotFound, parseBody, parseId } from "../../http/parse.ts";
import type { AuthenticatedEnv } from "../auth/require-user.ts";
import type { NoteRepository } from "../notes/repository.ts";
import { dayIn } from "../progress/days.ts";
import { parseTimeZone } from "../progress/routes.ts";
import type { PlannerRepository } from "./repository.ts";
import type { PlannerProblem, PlannerResult, PlannerService } from "./service.ts";

/** Six weeks fill a month's page. */
const MAX_CALENDAR_DAYS = 42;

const messages: Record<Exclude<PlannerProblem, "not-found">, string> = {
  "nothing-to-plan": "Enter a goal, or add a topic to study first.",
  past: "Choose today or a later day.",
  "no-time": "Those days are already full.",
  "unknown-topic": "Choose one of your own topics.",
  "outside-schedule": "Choose one of the schedule's days.",
  full: "This schedule can't hold any more steps.",
};

function respond(c: Context, result: PlannerResult, status: 200 | 201 = 200) {
  if ("id" in result) return c.json({ id: result.id }, status);
  if ("planError" in result) return errorResponse(c, 503, "internal_error", result.planError);
  if (result.problem === "not-found") return errorResponse(c, 404, "not_found", "Not found.");
  return errorResponse(c, 400, "bad_request", messages[result.problem]);
}

function parseRange(c: Context) {
  const [from, to] = [daySchema.safeParse(c.req.query("from")), daySchema.safeParse(c.req.query("to"))];
  const length = from.success && to.success ? daysBetween(from.data, to.data).length : 0;
  if (!from.success || !to.success || length < 1 || length > MAX_CALENDAR_DAYS) {
    throw new HTTPException(400, { message: "Those dates aren't valid." });
  }
  return { from: from.data, to: to.data };
}

export function createPlannerRoutes(
  planner: PlannerService,
  plans: PlannerRepository,
  notes: NoteRepository,
  signedIn: MiddlewareHandler<AuthenticatedEnv>,
) {
  return new Hono<AuthenticatedEnv>()
    .get("/calendar", signedIn, async (c) => {
      const { id } = c.get("user");
      const { from, to } = parseRange(c);
      const today = dayIn(parseTimeZone(c))(new Date());
      const [calendar, dayNotes] = await Promise.all([plans.calendar(id, from, to, today), notes.between(id, from, to)]);
      return c.json({ ...calendar, notes: dayNotes });
    })
    .post("/schedules", signedIn, async (c) =>
      respond(c, await planner.create(c.get("user").id, await parseBody(c, createScheduleSchema)), 201),
    )
    .post("/schedules/:id/replan", signedIn, async (c) => {
      const { timeZone } = await parseBody(c, replanSchema);
      return respond(c, await planner.replan(c.get("user").id, parseId(c), timeZone));
    })
    .delete("/schedules/:id", signedIn, async (c) => {
      orNotFound(await plans.delete(c.get("user").id, parseId(c)));
      return c.json(null);
    })
    .post("/schedules/:id/tasks", signedIn, async (c) =>
      respond(c, await planner.addTask(c.get("user").id, parseId(c), await parseBody(c, taskInputSchema)), 201),
    )
    .put("/study-tasks/:id", signedIn, async (c) =>
      respond(c, await planner.editTask(c.get("user").id, parseId(c), await parseBody(c, taskInputSchema))),
    )
    .patch("/study-tasks/:id", signedIn, async (c) => {
      const { done } = await parseBody(c, updateTaskSchema);
      orNotFound(await plans.setDone(c.get("user").id, parseId(c), done));
      return c.json(null);
    })
    .delete("/study-tasks/:id", signedIn, async (c) => {
      orNotFound(await plans.deleteTask(c.get("user").id, parseId(c)));
      return c.json(null);
    });
}
