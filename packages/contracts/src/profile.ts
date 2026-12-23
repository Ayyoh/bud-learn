import { z } from "zod";

export const learningLevels = ["beginner", "intermediate", "advanced"] as const;

export const learnerProfileSchema = z.object({
  /** Null until the student chooses; the tutor then judges from the conversation. */
  level: z.enum(learningLevels).nullable(),
  about: z.string().trim().max(500, "Use 500 characters or fewer."),
});

export type LearnerProfile = z.infer<typeof learnerProfileSchema>;
