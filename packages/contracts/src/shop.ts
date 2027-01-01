import { z } from "zod";
import { idSchema } from "./ids.ts";
import { timeZoneSchema } from "./progress.ts";

// What coins can buy. How each one looks is up to the client.

export const borders = [
  { key: "ink", name: "Double ring", price: 60 },
  { key: "ember", name: "Ember", price: 120 },
  { key: "ocean", name: "Ocean", price: 120 },
  { key: "forest", name: "Forest", price: 120 },
  { key: "candy", name: "Candy", price: 200 },
  { key: "gold", name: "Gold", price: 350 },
  { key: "aurora", name: "Aurora", price: 500 },
] as const;

export const banners = [
  { key: "notebook", name: "Notebook", price: 80 },
  { key: "hills", name: "Green hills", price: 150 },
  { key: "waves", name: "Waves", price: 150 },
  { key: "chalkboard", name: "Chalkboard", price: 200 },
  { key: "sunset", name: "Sunset", price: 250 },
  { key: "night", name: "Night sky", price: 300 },
  { key: "party", name: "Party", price: 350 },
] as const;

/** For Bud, who can wear any of them together. */
export const outfits = [
  { key: "bow_tie", name: "Bow tie", price: 50 },
  { key: "glasses", name: "Glasses", price: 80 },
  { key: "scarf", name: "Scarf", price: 120 },
  { key: "headphones", name: "Headphones", price: 200 },
  { key: "cap", name: "Graduation cap", price: 250 },
  { key: "wizard_hat", name: "Wizard hat", price: 350 },
  { key: "crown", name: "Crown", price: 500 },
] as const;

export type BorderKey = (typeof borders)[number]["key"];
export type BannerKey = (typeof banners)[number]["key"];
export type OutfitKey = (typeof outfits)[number]["key"];
/** The banner is the student's own picture. */
export const OWN_BANNER = "own";
export type ItemKey = BorderKey | BannerKey | OutfitKey;

const keysOf = <Key extends string>(items: readonly { key: Key }[]) => z.enum(items.map(({ key }) => key));

/** What the student and Bud wear. Null is the plain look everyone starts with. */
export const lookSchema = z.object({
  border: keysOf<BorderKey>(borders).nullable(),
  banner: keysOf<BannerKey | typeof OWN_BANNER>([...banners, { key: OWN_BANNER }]).nullable(),
  outfits: z.array(keysOf<OutfitKey>(outfits)).max(outfits.length),
});
export type Look = z.infer<typeof lookSchema>;
export const PLAIN_LOOK: Look = { border: null, banner: null, outfits: [] };

export interface ShopItem {
  part: "border" | "banner" | "outfit";
  key: ItemKey;
  name: string;
  price: number;
}
export const shopItems: ShopItem[] = [
  ...borders.map((item) => ({ part: "border" as const, ...item })),
  ...banners.map((item) => ({ part: "banner" as const, ...item })),
  ...outfits.map((item) => ({ part: "outfit" as const, ...item })),
];

const itemKeySchema = keysOf<ItemKey>(shopItems);
export const purchaseSchema = z.object({ item: itemKeySchema });
export const wardrobeSchema = z.object({ owned: z.array(itemKeySchema), look: lookSchema });
export type Wardrobe = z.infer<typeof wardrobeSchema>;

/** Used up rather than kept. */
export const powerUps = ["freeze", "repair", "xp_boost", "quest_boost"] as const;
export type PowerUp = (typeof powerUps)[number];
export const POWER_UP_PRICES: Record<PowerUp, number> = { freeze: 100, repair: 250, xp_boost: 100, quest_boost: 20 };

/** A freeze covers a day without studying. Enough for a weekend, but not for a holiday from learning. */
export const MAX_FREEZES = 2;
/** A streak can be repaired until this many days were missed. */
export const MAX_REPAIR_DAYS = 3;
/** Shorter streaks are easier to build again than to pay for. */
export const MIN_REPAIR_STREAK = 2;
/** How many times as much boosted XP and quest coins are worth. */
export const BOOST = 2;
export const XP_BOOST_MINUTES = 60;

/** The id comes from the client, so sending the same purchase twice buys one. */
export const buyPowerUpSchema = z.object({ id: idSchema, powerUp: z.enum(powerUps), timeZone: timeZoneSchema });
export type BuyPowerUp = z.infer<typeof buyPowerUpSchema>;
