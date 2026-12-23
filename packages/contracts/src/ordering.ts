import { z } from "zod";
import { idSchema } from "./ids.ts";

/** The lists a student can sort by hand. */
export const sortableListSchema = z.enum(["documents", "quizzes", "decks", "subjects"]);
export type SortableList = z.infer<typeof sortableListSchema>;

/** Everything in the list, in its new order. Whatever is left out, such as something just added, comes first. */
export const saveOrderSchema = z.object({ ids: z.array(idSchema).max(5000) });
