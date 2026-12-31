import { friendsSchema, listedSchema, personListSchema, setUsernameSchema, showOnlineSchema } from "@budlearn/contracts";
import { type Http, noContent } from "../http.ts";

const at = (list: "friends" | "blocks", username: string) => `/api/${list}/${encodeURIComponent(username)}`;

export const friends = ({ request }: Http) => ({
  /** Friends, requests and blocked people, with the student's own username. */
  getFriends: (signal?: AbortSignal) => request("/api/friends", friendsSchema, { signal }),
  setUsername: (username: string) => request("/api/username", setUsernameSchema, { method: "PUT", body: { username } }),
  /** Whether others see the student among random people and in searches. */
  setListed: (listed: boolean) => request("/api/username/listed", listedSchema, { method: "PUT", body: { listed } }),
  /** Whether friends see when the student is online. */
  setShowOnline: (showOnline: boolean) => request("/api/username/online", showOnlineSchema, { method: "PUT", body: { showOnline } }),
  /** Says that the student is here. They count as online for a while after it. */
  sayOnline: (signal?: AbortSignal) => request("/api/presence", noContent, { method: "PUT", signal }),
  /** People whose name or username is close to the search, or a random few without one. */
  findPeople: (search: string, signal?: AbortSignal) =>
    request(`/api/people?${new URLSearchParams({ search })}`, personListSchema, { signal }),
  /** Sends a request, or accepts theirs. */
  addFriend: (username: string) => request(at("friends", username), noContent, { method: "PUT" }),
  /** Also declines a request or takes one back. */
  removeFriend: (username: string) => request(at("friends", username), noContent, { method: "DELETE" }),
  blockPerson: (username: string) => request(at("blocks", username), noContent, { method: "PUT" }),
  unblockPerson: (username: string) => request(at("blocks", username), noContent, { method: "DELETE" }),
});
