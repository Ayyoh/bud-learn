import { type ItemKey, type Look, shopItems, type Wardrobe } from "@budlearn/contracts";
import { AppError, notFound } from "../../core/errors.ts";
import type { Database } from "../../infra/db/client.ts";
import type { RewardService } from "../rewards/index.ts";
import type { ShopRepository } from "./repository.ts";

interface ShopDependencies {
  db: Pick<Database, "transaction">;
  shop: ShopRepository;
  rewards: RewardService;
}

export function createShopService({ db, shop, rewards }: ShopDependencies) {
  return {
    wardrobe: (userId: string) => shop.wardrobe(userId),
    look: (userId: string) => shop.look(userId),

    /** Pays for an item and puts it on. Buying one again changes nothing, so a repeated request never costs twice. */
    async buy(userId: string, key: ItemKey): Promise<Wardrobe> {
      const item = shopItems.find((item) => item.key === key);
      if (!item) throw notFound();
      await db.transaction(async (tx) => {
        if (!(await shop.addItem(tx, userId, key))) return;
        await rewards.spend(tx, userId, item.price);
        await shop.saveLook(userId, { [item.part]: key }, tx);
      });
      return shop.wardrobe(userId);
    },

    async wear(userId: string, look: Look): Promise<Wardrobe> {
      const owned = new Set<string>(await shop.owned(userId));
      if (Object.values(look).some((key) => key !== null && !owned.has(key))) {
        throw new AppError("bad_request", "You can only wear what you own.");
      }
      await shop.saveLook(userId, look);
      return shop.wardrobe(userId);
    },
  };
}

export type ShopService = ReturnType<typeof createShopService>;
