import { z } from "zod";

export const currentUserSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  createdAt: z.iso.datetime(),
});

/** How many accounts can be signed in at once in one browser. */
export const MAX_ACCOUNTS = 5;

export type CurrentUser = z.infer<typeof currentUserSchema>;
