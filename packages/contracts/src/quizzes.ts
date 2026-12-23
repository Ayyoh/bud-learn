import { z } from "zod";
import { idSchema } from "./ids.ts";
import { difficultySchema, newStudySetSchema, originSchema, studySetSchema, topicRefSchema } from "./study.ts";

export const questionTypes = ["multiple_choice", "true_false", "identification", "short_answer"] as const;
export const questionTypeSchema = z.enum(questionTypes);
export const QUIZ_SIZES = [5, 10, 15] as const;
export const RESPONSE_MAX_LENGTH = 1000;

export const createQuizSchema = newStudySetSchema.extend({
  difficulty: difficultySchema,
  types: z.array(questionTypeSchema).min(1, "Choose at least one kind of question.").max(questionTypes.length),
  count: z.literal(QUIZ_SIZES),
});

export const quizSchema = studySetSchema.extend({
  difficulty: difficultySchema,
  questionCount: z.number().int(),
  attemptCount: z.number().int(),
  /** Percent, from finished attempts. Null before the first one. */
  bestScore: z.number().int().nullable(),
});
export const quizListSchema = z.array(quizSchema);

/** Has no answer in it, so the page can't give one away. */
export const quizQuestionSchema = z.object({
  id: idSchema,
  type: questionTypeSchema,
  prompt: z.string(),
  /** For multiple choice and true or false. */
  options: z.array(z.string()),
});

export const attemptSchema = z.object({
  id: idSchema,
  score: z.number().int(),
  completedAt: z.iso.datetime(),
});

export const quizDetailSchema = quizSchema.extend({
  questions: z.array(quizQuestionSchema),
  /** Newest first. */
  attempts: z.array(attemptSchema),
});

/** The id comes from the client, so sending the same attempt twice records it once. */
export const submitAttemptSchema = z.object({
  id: idSchema,
  answers: z
    .array(z.object({ questionId: idSchema, response: z.string().trim().max(RESPONSE_MAX_LENGTH) }))
    .max(Math.max(...QUIZ_SIZES)),
});

export const verdictSchema = z.enum(["correct", "partial", "incorrect"]);

export const attemptDetailSchema = attemptSchema.extend({
  quiz: z.object({
    id: idSchema,
    title: z.string(),
    /** What it was made from, while that still exists. */
    documentId: idSchema.nullable(),
  }),
  topic: topicRefSchema.nullable(),
  answers: z.array(
    quizQuestionSchema.extend({
      concept: z.string(),
      response: z.string(),
      verdict: verdictSchema,
      correctAnswer: z.string(),
      explanation: z.string(),
      /** What the AI said about a written answer. Empty when the answer was checked without it. */
      feedback: z.string(),
      origin: originSchema,
    }),
  ),
});

/** A topic the student often gets wrong, worked out from their recorded answers. */
export const weakTopicSchema = z.object({
  topic: topicRefSchema,
  score: z.number().int(),
  answered: z.number().int(),
  /** What they missed, most recent first. */
  concepts: z.array(z.string()),
});
export const weakTopicListSchema = z.array(weakTopicSchema);

export type QuestionType = z.infer<typeof questionTypeSchema>;
export type CreateQuiz = z.infer<typeof createQuizSchema>;
export type Quiz = z.infer<typeof quizSchema>;
export type QuizQuestion = z.infer<typeof quizQuestionSchema>;
export type QuizDetail = z.infer<typeof quizDetailSchema>;
export type SubmitAttempt = z.infer<typeof submitAttemptSchema>;
export type AttemptDetail = z.infer<typeof attemptDetailSchema>;
export type Verdict = z.infer<typeof verdictSchema>;
export type WeakTopic = z.infer<typeof weakTopicSchema>;
