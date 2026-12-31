import { type CreateGroup, createdSchema, groupGoalSchema, groupSchema, type SetGroupGoal, weeklyRankingSchema } from "@budlearn/contracts";
import { type Http, noContent } from "../http.ts";

/** Study groups. What is written in them is in messages.ts. */
export const groups = ({ request }: Http) => ({
  createGroup: (group: CreateGroup) => request("/api/groups", createdSchema, { method: "POST", body: group }),
  getGroup: (id: string, signal?: AbortSignal) => request(`/api/groups/${id}`, groupSchema, { signal }),
  renameGroup: (id: string, name: string) => request(`/api/groups/${id}`, noContent, { method: "PUT", body: { name } }),
  addToGroup: (id: string, usernames: string[]) => request(`/api/groups/${id}/members`, noContent, { method: "POST", body: { usernames } }),
  /** Takes someone out of a group. With the student's own username, they leave it. */
  removeFromGroup: (id: string, username: string) =>
    request(`/api/groups/${id}/members/${encodeURIComponent(username)}`, noContent, { method: "DELETE" }),
  /** The members by the XP of this week. */
  getGroupGoal: (id: string, timeZone: string, signal?: AbortSignal) =>
    request(`/api/groups/${id}/goal?timeZone=${encodeURIComponent(timeZone)}`, groupGoalSchema, { signal }),
  /** From this week on. */
  setGroupGoal: (id: string, goal: SetGroupGoal) => request(`/api/groups/${id}/goal`, noContent, { method: "PUT", body: goal }),
  /** Takes the student's coins for a week in which the goal was reached. */
  collectGroupGoal: (id: string, week: string, timeZone: string) => request(`/api/groups/${id}/goal/collect`, noContent, { method: "POST", body: { week, timeZone } }),
  getGroupRanking: (id: string, timeZone: string, signal?: AbortSignal) =>
    request(`/api/groups/${id}/ranking?${new URLSearchParams({ timeZone })}`, weeklyRankingSchema, { signal }),
});
