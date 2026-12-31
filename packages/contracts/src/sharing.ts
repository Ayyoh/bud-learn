import { z } from "zod";
import { personSchema, usernameSchema } from "./friends.ts";
import { idSchema } from "./ids.ts";

// Quizzes and flashcard decks that friends send each other. Whoever gets one can add a copy of their own.

export const setKindSchema = z.enum(["quiz", "deck"]);
export type SetKind = z.infer<typeof setKindSchema>;

export const shareSetSchema = z.object({ kind: setKindSchema, setId: idSchema, username: usernameSchema });
export type ShareSet = z.infer<typeof shareSetSchema>;

export const sharedSetSchema = z.object({
  id: idSchema,
  kind: setKindSchema,
  title: z.string(),
  /** How many questions or cards are in it. */
  size: z.number().int(),
  from: personSchema,
  sharedAt: z.iso.datetime(),
});
export type SharedSet = z.infer<typeof sharedSetSchema>;
export const sharedSetListSchema = z.array(sharedSetSchema);
export const addedSetSchema = z.object({ kind: setKindSchema, id: idSchema });
