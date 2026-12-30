import { lookSchema, purchaseSchema } from "@budlearn/contracts";
import { parseBody } from "../../http/parse.ts";
import { createRouter } from "../../http/router.ts";
import type { ShopService } from "./service.ts";

export const createShopRoutes = (shop: ShopService) =>
  createRouter()
    .get("/wardrobe", async (c) => c.json(await shop.wardrobe(c.get("user").id)))
    .post("/wardrobe/items", async (c) => {
      const { item } = await parseBody(c, purchaseSchema);
      return c.json(await shop.buy(c.get("user").id, item), 201);
    })
    .put("/wardrobe/look", async (c) => c.json(await shop.wear(c.get("user").id, await parseBody(c, lookSchema))));
