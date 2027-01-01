import { renameDrawingSchema, saveDrawingSchema } from "@budlearn/contracts";
import { orNotFound, parseBody, parseId } from "../../http/parse.ts";
import { createRouter } from "../../http/router.ts";
import type { DrawingRepository } from "./repository.ts";

export function createDrawingRoutes(drawings: DrawingRepository) {
  return createRouter()
    .get("/drawings", async (c) => c.json(await drawings.list(c.get("user").id)))
    .get("/drawings/:id", async (c) =>
      c.json(orNotFound(await drawings.find(c.get("user").id, parseId(c)))),
    )
    .put("/drawings/:id", async (c) => {
      const content = await parseBody(c, saveDrawingSchema);
      return c.json(orNotFound(await drawings.save(c.get("user").id, parseId(c), content)));
    })
    .patch("/drawings/:id", async (c) => {
      const { name } = await parseBody(c, renameDrawingSchema);
      orNotFound(await drawings.rename(c.get("user").id, parseId(c), name));
      return c.json(null);
    })
    .delete("/drawings/:id", async (c) => {
      orNotFound(await drawings.delete(c.get("user").id, parseId(c)));
      return c.json(null);
    });
}
