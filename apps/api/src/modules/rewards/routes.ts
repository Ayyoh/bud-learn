import { buyPowerUpSchema } from "@budlearn/contracts";
import { parseBody, parseTimeZone } from "../../http/parse.ts";
import { createRouter } from "../../http/router.ts";
import type { RewardService } from "./service.ts";

export const createRewardRoutes = (rewards: RewardService) =>
  createRouter()
    .get("/rewards", async (c) => c.json(await rewards.find(c.get("user").id, parseTimeZone(c))))
    .post("/power-ups", async (c) => {
      await rewards.buyPowerUp(c.get("user").id, await parseBody(c, buyPowerUpSchema));
      return c.json(null, 201);
    });
