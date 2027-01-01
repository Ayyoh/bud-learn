import { shareSchema } from "@budlearn/contracts";
import { parseBody, parseId } from "../../http/parse.ts";
import { createRouter } from "../../http/router.ts";
import type { SharingService } from "./service.ts";

export const createSharingRoutes = (sharing: SharingService) =>
  createRouter()
    .get("/shared-sets", async (c) => c.json(await sharing.list(c.get("user").id)))
    .post("/shares", async (c) => {
      await sharing.share(c.get("user").id, await parseBody(c, shareSchema));
      return c.json(null, 201);
    })
    .post("/shared-sets/:id/add", async (c) => c.json(await sharing.add(c.get("user").id, parseId(c)), 201))
    .post("/sent-messages/:id/add", async (c) => c.json(await sharing.addFromMessage(c.get("user").id, parseId(c)), 201))
    .delete("/shared-sets/:id", async (c) => {
      await sharing.dismiss(c.get("user").id, parseId(c));
      return c.json(null);
    });
