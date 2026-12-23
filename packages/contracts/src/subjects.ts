import { z } from "zod";
import { idSchema } from "./ids.ts";

export const newNameSchema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(80, "Use 80 characters or fewer."),
});

export const topicSchema = z.object({ id: idSchema, name: z.string() });
export const subjectSchema = z.object({
  id: idSchema,
  name: z.string(),
  createdAt: z.iso.datetime(),
  topics: z.array(topicSchema),
});
export const subjectListSchema = z.array(subjectSchema);

export type Topic = z.infer<typeof topicSchema>;
export type Subject = z.infer<typeof subjectSchema>;
