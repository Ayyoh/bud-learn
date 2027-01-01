import { collectGoalSchema, setGroupGoalSchema } from "@budlearn/contracts";
import { parseBody, parseId, parseTimeZone } from "../../http/parse.ts";
import { createRouter } from "../../http/router.ts";
import type { GoalService } from "./service.ts";

export const createGoalRoutes = (goals: GoalService) =>
  createRouter()
    .get("/groups/:id/goal", async (c) => c.json(await goals.open(c.get("user").id, parseId(c), parseTimeZone(c))))
    .put("/groups/:id/goal", async (c) => {
      await goals.set(c.get("user").id, parseId(c), await parseBody(c, setGroupGoalSchema));
      return c.json(null);
    })
    .post("/groups/:id/goal/collect", async (c) => {
      const { week, timeZone } = await parseBody(c, collectGoalSchema);
      await goals.collect(c.get("user").id, parseId(c), week, timeZone);
      return c.json(null);
    });
