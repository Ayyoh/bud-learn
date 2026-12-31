import { type Audience, audienceSchema } from "@budlearn/contracts";

/**
 * The profile and the settings open over whatever page the student is on. Which one is part of the address, so ordinary
 * links open them, Back closes them, and going to another page does too.
 */
export interface WindowSearch {
  window?: "profile" | "settings" | undefined;
  /** Whose eyes to look at the profile through. */
  as?: Audience | undefined;
}

export const validateWindowSearch = ({ window, as }: Record<string, unknown>): WindowSearch => ({
  window: window === "profile" || window === "settings" ? window : undefined,
  as: audienceSchema.safeParse(as).data,
});

/** For the `search` of a link that stays on the page. Without a window it closes the one that is open. */
export const showWindow =
  (window?: WindowSearch["window"], as?: Audience) =>
  <T extends object>(search: T): T & WindowSearch => ({ ...search, window, as });
