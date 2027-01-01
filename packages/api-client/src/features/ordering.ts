import type { SortableList } from "@budlearn/contracts";
import { type Http, noContent } from "../http.ts";

export const ordering = ({ request }: Http) => ({
  /** Saves a list in the order of these ids. */
  saveOrder: (list: SortableList, ids: string[]) =>
    request(`/api/order/${list}`, noContent, { method: "PUT", body: { ids } }),
});
