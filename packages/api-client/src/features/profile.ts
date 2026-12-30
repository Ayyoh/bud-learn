import { learnerProfileSchema, type LearnerProfile } from "@budlearn/contracts";
import { type Http } from "../http.ts";

export const profile = ({ request }: Http) => ({
  getProfile: (signal?: AbortSignal) => request("/api/profile", learnerProfileSchema, { signal }),
  saveProfile: (profile: LearnerProfile) =>
    request("/api/profile", learnerProfileSchema, { method: "PUT", body: profile }),
});
