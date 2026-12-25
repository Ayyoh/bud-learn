import { saveOrderSchema, sortableListSchema } from "@budlearn/contracts";
import { Hono, type MiddlewareHandler } from "hono";
import { orNotFound, parseBody } from "../../http/parse.ts";
import type { AuthenticatedEnv } from "../auth/require-user.ts";
import type { OrderingRepository } from "./repository.ts";

export function createOrderingRoutes(ordering: OrderingRepository, signedIn: MiddlewareHandler<AuthenticatedEnv>) {
  return new Hono<AuthenticatedEnv>().put("/order/:list", signedIn, async (c) => {
    const list = sortableListSchema.safeParse(c.req.param("list")).data;
    orNotFound(list !== undefined);
    const { ids } = await parseBody(c, saveOrderSchema);
    if (list) await ordering.save(c.get("user").id, list, ids);
    return c.json(null);
  });
}
