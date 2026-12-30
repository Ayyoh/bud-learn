import { currentUserSchema, type CurrentUser } from "@budlearn/contracts";
import { ApiError, type Http } from "../http.ts";

export const auth = ({ request }: Http) => ({
  /** The signed-in student, or null when nobody is signed in. */
  async getCurrentUser(signal?: AbortSignal): Promise<CurrentUser | null> {
    try {
      return await request("/api/me", currentUserSchema, { signal });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }
  },
});
