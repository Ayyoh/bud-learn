import { addedSetSchema, sharedSetListSchema, type ShareSet } from "@budlearn/contracts";
import { type Http, noContent } from "../http.ts";

export const sharing = ({ request }: Http) => ({
  /** Quizzes and decks that friends sent. */
  listSharedSets: (signal?: AbortSignal) => request("/api/shared-sets", sharedSetListSchema, { signal }),
  shareSet: (share: ShareSet) => request("/api/shared-sets", noContent, { method: "POST", body: share }),
  /** Gives the student a copy of their own. */
  addSharedSet: (id: string) => request(`/api/shared-sets/${id}/add`, addedSetSchema, { method: "POST" }),
  dismissSharedSet: (id: string) => request(`/api/shared-sets/${id}`, noContent, { method: "DELETE" }),
});
