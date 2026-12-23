import { makePlanSchema, updateTaskSchema } from "@budlearn/contracts";
import { Hono, type MiddlewareHandler } from "hono";
import { errorResponse } from "../../http/errors.ts";
import { orNotFound, parseBody, parseId } from "../../http/parse.ts";
import type { AuthenticatedEnv } from "../auth/require-user.ts";
import { parseTimeZone } from "../progress/routes.ts";
import type { PlannerRepository } from "./repository.ts";
import type { PlannerService } from "./service.ts";

export function createPlannerRoutes(
  planner: PlannerService,
  plans: PlannerRepository,
  signedIn: MiddlewareHandler<AuthenticatedEnv>,
) {
  return new Hono<AuthenticatedEnv>()
    .get("/plan", signedIn, async (c) => c.json(await planner.find(c.get("user").id, parseTimeZone(c))))
    .put("/plan", signedIn, async (c) => {
      const result = await planner.make(c.get("user").id, await parseBody(c, makePlanSchema));
      if ("plan" in result) return c.json(result.plan);
      if ("planError" in result) return errorResponse(c, 503, "internal_error", result.planError);
      return errorResponse(c, 400, "bad_request", "Enter a goal, or add a topic to study first.");
    })
    .patch("/plan/tasks/:id", signedIn, async (c) => {
      const { done } = await parseBody(c, updateTaskSchema);
      orNotFound(await plans.setDone(c.get("user").id, parseId(c), done));
      return c.json(null);
    });
}
