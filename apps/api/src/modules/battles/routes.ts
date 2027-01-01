import { answerBattleSchema, joinBattleSchema, searchBattleSchema } from "@budlearn/contracts";
import { parseBody, parseId } from "../../http/parse.ts";
import { createRouter } from "../../http/router.ts";
import type { BattleService } from "./service.ts";

export const createBattleRoutes = (battles: BattleService) =>
  createRouter()
    .get("/battles", async (c) => c.json(await battles.overview(c.get("user").id)))
    .post("/battles/search", async (c) => c.json(await battles.search(c.get("user").id, await parseBody(c, searchBattleSchema))))
    .delete("/battles/search", async (c) => c.json({ battleId: await battles.leave(c.get("user").id) }))
    .post("/battles/join", async (c) =>
      c.json({ battleId: await battles.join(c.get("user").id, await parseBody(c, joinBattleSchema)) }, 201),
    )
    .get("/battles/challenges", async (c) => c.json(await battles.challenges(c.get("user").id)))
    .delete("/battles/challenges/:code", async (c) => {
      await battles.decline(c.get("user").id, c.req.param("code"));
      return c.json(null);
    })
    .get("/battles/:id", async (c) => c.json(await battles.find(c.get("user").id, parseId(c))))
    .post("/battles/:id/answers", async (c) =>
      c.json(await battles.answer(c.get("user").id, parseId(c), await parseBody(c, answerBattleSchema))),
    )
    .post("/battles/:id/give-up", async (c) => c.json(await battles.giveUp(c.get("user").id, parseId(c))));
