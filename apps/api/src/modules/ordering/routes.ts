import { saveOrderSchema, sortableListSchema } from "@budlearn/contracts";
import { orNotFound, parseBody } from "../../http/parse.ts";
import { createRouter } from "../../http/router.ts";
import type { OrderingRepository } from "./repository.ts";

export function createOrderingRoutes(ordering: OrderingRepository) {
  return createRouter().put("/order/:list", async (c) => {
    const list = sortableListSchema.safeParse(c.req.param("list")).data;
    orNotFound(list !== undefined);
    const { ids } = await parseBody(c, saveOrderSchema);
    if (list) await ordering.save(c.get("user").id, list, ids);
    return c.json(null);
  });
}
