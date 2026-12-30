import { type ItemKey, type Look, PLAIN_LOOK, type Wardrobe } from "@budlearn/contracts";
import { asc, eq } from "drizzle-orm";
import type { Database, Transaction } from "../../infra/db/client.ts";
import { ownedItem, studentLook } from "../../infra/db/schema.ts";

type Reader = Pick<Transaction, "select">;

export function createShopRepository(db: Database) {
  const owned = async (userId: string, from: Reader = db) =>
    (await from.select({ item: ownedItem.item }).from(ownedItem).where(eq(ownedItem.userId, userId)).orderBy(asc(ownedItem.boughtAt))).map(
      ({ item }) => item,
    );
  async function look(userId: string, from: Reader = db): Promise<Look> {
    const [row] = await from
      .select({ border: studentLook.border, banner: studentLook.banner, outfits: studentLook.outfits })
      .from(studentLook)
      .where(eq(studentLook.userId, userId));
    return row ?? PLAIN_LOOK;
  }

  return {
    owned,
    look,

    async wardrobe(userId: string): Promise<Wardrobe> {
      const [items, worn] = await Promise.all([owned(userId), look(userId)]);
      return { owned: items, look: worn };
    },

    /** False when the student has it already. */
    async addItem(tx: Transaction, userId: string, item: ItemKey): Promise<boolean> {
      const rows = await tx.insert(ownedItem).values({ userId, item }).onConflictDoNothing().returning({ item: ownedItem.item });
      return rows.length > 0;
    },

    async saveLook(userId: string, worn: Partial<Look>, to: Pick<Transaction, "insert"> = db): Promise<void> {
      await to
        .insert(studentLook)
        .values({ userId, ...worn })
        .onConflictDoUpdate({ target: studentLook.userId, set: worn });
    },
  };
}

export type ShopRepository = ReturnType<typeof createShopRepository>;
