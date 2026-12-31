import type { Audience } from "@budlearn/contracts";
import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { timeZone } from "@/lib/days";

export const profileQuery = queryOptions({
  queryKey: ["profile"],
  queryFn: ({ signal }) => api.getProfile(signal),
});

/** Changes with nearly everything the student does, so it is counted again on every visit. */
export const statisticsQuery = queryOptions({
  queryKey: ["statistics"],
  queryFn: ({ signal }) => api.getStatistics(signal),
});

/** The student's own profile, as someone else would see it. "me" shows everything. */
export const profileCardQuery = (viewer: Audience) =>
  queryOptions({
    queryKey: ["profile-card", viewer],
    queryFn: ({ signal }) => api.getProfileCard(viewer, timeZone(), signal),
  });

export const weeklyRankingQuery = queryOptions({
  queryKey: ["weekly-ranking"],
  queryFn: ({ signal }) => api.getWeeklyRanking(timeZone(), signal),
});

export const privacyQuery = queryOptions({
  queryKey: ["profile-privacy"],
  queryFn: ({ signal }) => api.getPrivacy(signal),
});
