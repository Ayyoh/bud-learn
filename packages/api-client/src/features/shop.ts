import { type ItemKey, type Look, wardrobeSchema } from "@budlearn/contracts";
import { type Http } from "../http.ts";

export const shop = ({ request }: Http) => ({
  /** What the student owns and wears. */
  getWardrobe: (signal?: AbortSignal) => request("/api/wardrobe", wardrobeSchema, { signal }),
  /** Buys an item and puts it on. */
  buyItem: (item: ItemKey) => request("/api/wardrobe/items", wardrobeSchema, { method: "POST", body: { item } }),
  saveLook: (look: Look) => request("/api/wardrobe/look", wardrobeSchema, { method: "PUT", body: look }),
});
