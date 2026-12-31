import { z } from "zod";
import { sourceSchema } from "./documents.ts";
import { idSchema } from "./ids.ts";

// What quizzes and flashcard decks have in common: AI writes them from something the student chose, or the student does.

/** What to write about. */
export const studySourceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("document"), documentId: idSchema }),
  z.object({ kind: z.literal("topic"), topicId: idSchema }),
  z.object({
    kind: z.literal("custom"),
    text: z.string().trim().min(2, "Enter what to study.").max(120, "Use 120 characters or fewer."),
  }),
]);

export const newStudySetSchema = z.object({
  source: studySourceSchema,
  /** Narrows the source, such as "only the causes of the war". */
  focus: z.string().trim().max(200, "Use 200 characters or fewer.").default(""),
});

/** What every quiz or deck the student writes themselves starts with. */
export const newOwnSetSchema = z.object({
  title: z.string().trim().min(1, "Enter a title.").max(120, "Use 120 characters or fewer."),
  topicId: idSchema.nullable(),
});

export const topicRefSchema = z.object({ id: idSchema, name: z.string(), subjectName: z.string() });

export const studySetSchema = z.object({
  id: idSchema,
  title: z.string(),
  /** Written by the student rather than by AI. */
  own: z.boolean(),
  /** The friend this is a copy from. */
  sharedBy: z.string().nullable(),
  topic: topicRefSchema.nullable(),
  document: z.object({ id: idSchema, name: z.string() }).nullable(),
  status: z.enum(["processing", "ready", "failed"]),
  /** Why writing it failed, in words a student can act on. */
  error: z.string().nullable(),
  /** Set when the document was too long to use in full. */
  coverage: z.string().nullable(),
  createdAt: z.iso.datetime(),
});

export const createdSchema = z.object({ id: idSchema });

export const difficulties = ["easy", "medium", "hard"] as const;
export const difficultySchema = z.enum(difficulties);

/** The passage something was written from. Null when it came from general knowledge. */
export const originSchema = sourceSchema.omit({ number: true }).nullable();

export type StudySource = z.infer<typeof studySourceSchema>;
export type NewStudySet = z.infer<typeof newStudySetSchema>;
export type StudySet = z.infer<typeof studySetSchema>;
export type TopicRef = z.infer<typeof topicRefSchema>;
export type Difficulty = z.infer<typeof difficultySchema>;
export type Origin = z.infer<typeof originSchema>;
