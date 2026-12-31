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
});
export type Person = z.infer<typeof personSchema>;

export const friendsSchema = z.object({
  /** The student's own. Null until they choose one, and nobody can find them before that. */
  username: z.string().nullable(),
  friends: z.array(personSchema),
  /** Requests waiting for the student, and those waiting for others. */
  received: z.array(personSchema),
  sent: z.array(personSchema),
  blocked: z.array(personSchema),
});
export type Friends = z.infer<typeof friendsSchema>;

/** What someone is to the student. "blocked" means that the student blocked them. */
export const relationSchema = z.enum(["self", "none", "sent", "received", "friends", "blocked"]);
export type Relation = z.infer<typeof relationSchema>;
