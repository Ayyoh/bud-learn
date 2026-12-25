import { renameDrawingSchema, saveDrawingSchema } from "@budlearn/contracts";
import { Hono, type MiddlewareHandler } from "hono";
import { orNotFound, parseBody, parseId } from "../../http/parse.ts";
import type { AuthenticatedEnv } from "../auth/require-user.ts";
import type { DrawingRepository } from "./repository.ts";

export function createDrawingRoutes(drawings: DrawingRepository, signedIn: MiddlewareHandler<AuthenticatedEnv>) {
  return new Hono<AuthenticatedEnv>()
    .get("/drawings", signedIn, async (c) => c.json(await drawings.list(c.get("user").id)))
    .get("/drawings/:id", signedIn, async (c) =>
      c.json(orNotFound(await drawings.find(c.get("user").id, parseId(c)))),
    )
    .put("/drawings/:id", signedIn, async (c) => {
      const content = await parseBody(c, saveDrawingSchema);
      return c.json(orNotFound(await drawings.save(c.get("user").id, parseId(c), content)));
    })
    .patch("/drawings/:id", signedIn, async (c) => {
      const { name } = await parseBody(c, renameDrawingSchema);
      orNotFound(await drawings.rename(c.get("user").id, parseId(c), name));
      return c.json(null);
    })
    .delete("/drawings/:id", signedIn, async (c) => {
      orNotFound(await drawings.delete(c.get("user").id, parseId(c)));
      return c.json(null);
    });
}
