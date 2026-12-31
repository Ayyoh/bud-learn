import { addedSetSchema, type Share, sharedSetListSchema } from "@budlearn/contracts";
import { type Http, noContent } from "../http.ts";

export const sharing = ({ request }: Http) => ({
  /** Sends something of the student's own to a friend or a group. */
  share: (share: Share) => request("/api/shares", noContent, { method: "POST", body: share }),
  /** Quizzes and decks that friends sent. */
  listSharedSets: (signal?: AbortSignal) => request("/api/shared-sets", sharedSetListSchema, { signal }),
  /** Gives the student a copy of their own. */
  addSharedSet: (id: string) => request(`/api/shared-sets/${id}/add`, addedSetSchema, { method: "POST" }),
  /** The same for one that was sent to a group, by its message. */
  addSentSet: (messageId: string) => request(`/api/sent-messages/${messageId}/add`, addedSetSchema, { method: "POST" }),
  dismissSharedSet: (id: string) => request(`/api/shared-sets/${id}`, noContent, { method: "DELETE" }),
});
