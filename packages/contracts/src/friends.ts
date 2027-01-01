import { z } from "zod";
import { idSchema } from "./ids.ts";
import { lookSchema } from "./shop.ts";

// Usernames, friends and blocking.

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  // People write it the way it is shown.
  .transform((name) => name.replace(/^@/, ""))
  .pipe(
    z
      .string()
      .min(USERNAME_MIN, `Use at least ${USERNAME_MIN} characters.`)
      .max(USERNAME_MAX, `Use ${USERNAME_MAX} characters or fewer.`)
      .regex(/^[a-z][a-z0-9_]*$/, "Use letters, numbers and _, and start with a letter."),
  );
export const setUsernameSchema = z.object({ username: usernameSchema });

/** Friends and requests that are still waiting, together. */
export const MAX_FRIENDS = 200;

/** What shows of someone in a list. */
export const personSchema = z.object({
  username: z.string(),
  name: z.string(),
  border: lookSchema.shape.border,
  /** Id of their profile picture. */
  avatar: idSchema.nullable(),
  banner: lookSchema.shape.banner,
  /** Id of their own banner picture, for when that is their banner. */
  bannerPicture: idSchema.nullable(),
});
export type Person = z.infer<typeof personSchema>;
export const personListSchema = z.array(personSchema);

/** How many people a search or the suggestions bring. */
export const PEOPLE_SHOWN = 8;
export const SEARCH_MAX = 40;

/** Whether the student shows up among suggestions and in searches. Their exact username always finds them. */
export const listedSchema = z.object({ listed: z.boolean() });

/** Whether others can send the student friend requests. The student can always ask others. */
export const takesRequestsSchema = z.object({ takesRequests: z.boolean() });
/** How long someone whose request was declined has to wait before asking the same student again. */
export const ASK_AGAIN_DAYS = 7;

/** Someone the student may want to add. */
export const suggestionListSchema = z.array(
  personSchema.extend({
    /** How many friends they have in common. */
    mutual: z.number().int(),
  }),
);
export type Suggestion = z.infer<typeof suggestionListSchema>[number];

/** Whether friends can see that the student is online. */
export const showOnlineSchema = z.object({ showOnline: z.boolean() });
/** How often someone who has BudLearn in view says so, and how long after the last time they still count as online. */
export const ONLINE_SIGN_MS = 30_000;
export const ONLINE_FOR_MS = 75_000;

export const friendSchema = personSchema.extend({
  /** Never for those who don't show it. */
  online: z.boolean(),
});
export type Friend = z.infer<typeof friendSchema>;

export const friendsSchema = z.object({
  /** The student's own. */
  username: z.string(),
  listed: z.boolean(),
  showOnline: z.boolean(),
  takesRequests: z.boolean(),
  /** Whether others see when the student read their messages and is typing. */
  showSeen: z.boolean(),
  /** Those who are online first. */
  friends: z.array(friendSchema),
  /** Requests waiting for the student, and those waiting for others. */
  received: z.array(personSchema),
  sent: z.array(personSchema),
  blocked: z.array(personSchema),
});
export type Friends = z.infer<typeof friendsSchema>;

/** What someone is to the student. "blocked" means that the student blocked them. */
export const relationSchema = z.enum(["self", "none", "sent", "received", "friends", "blocked"]);
export type Relation = z.infer<typeof relationSchema>;
