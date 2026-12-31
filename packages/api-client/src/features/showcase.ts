import { type AchievementKey, type Audience, pinsSchema, type Privacy, privacySchema, profileCardSchema, visitSchema, weeklyRankingSchema } from "@budlearn/contracts";
import { type Http } from "../http.ts";

export const showcase = ({ request }: Http) => ({
  /** The student's own profile, as a kind of visitor sees it. */
  getProfileCard: (as: Audience, timeZone: string, signal?: AbortSignal) =>
    request(`/api/profile-card?${new URLSearchParams({ as, timeZone })}`, profileCardSchema, { signal }),
  /** Someone else's profile, and what they are to the student. */
  getPerson: (username: string, timeZone: string, signal?: AbortSignal) =>
    request(`/api/people/${encodeURIComponent(username)}?${new URLSearchParams({ timeZone })}`, visitSchema, { signal }),
  /** The student and their friends by this week's XP. */
  getWeeklyRanking: (timeZone: string, signal?: AbortSignal) =>
    request(`/api/weekly-ranking?${new URLSearchParams({ timeZone })}`, weeklyRankingSchema, { signal }),
  getPrivacy: (signal?: AbortSignal) => request("/api/profile-privacy", privacySchema, { signal }),
  savePrivacy: (privacy: Privacy) => request("/api/profile-privacy", privacySchema, { method: "PUT", body: privacy }),
  /** Chooses which achievements show first. */
  savePins: (pins: AchievementKey[]) => request("/api/profile-pins", pinsSchema, { method: "PUT", body: { pins } }),
});
