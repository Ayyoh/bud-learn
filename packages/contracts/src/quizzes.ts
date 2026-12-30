import { z } from "zod";
import { idSchema } from "./ids.ts";
import { timeZoneSchema } from "./progress.ts";
import { difficultySchema, newOwnSetSchema, newStudySetSchema, originSchema, studySetSchema, topicRefSchema } from "./study.ts";

export const questionTypes = ["multiple_choice", "true_false", "identification", "short_answer"] as const;
export const questionTypeSchema = z.enum(questionTypes);
export const QUIZ_SIZES = [5, 10, 15] as const;
export const RESPONSE_MAX_LENGTH = 1000;

export const createQuizSchema = newStudySetSchema.extend({
  difficulty: difficultySchema,
  types: z.array(questionTypeSchema).min(1, "Choose at least one kind of question.").max(questionTypes.length),
  count: z.literal(QUIZ_SIZES),
});

export const OWN_QUIZ_MAX_QUESTIONS = 30;
/** Written answers are checked by AI in one request, which can only be so long. */
export const OWN_QUIZ_MAX_WRITTEN = 15;
export const OPTION_LIMITS = { min: 2, max: 6 } as const;

const written = (max: number, missing: string) =>
  z.string().trim().min(1, missing).max(max, `Use ${max} characters or fewer.`);
const ownQuestionFields = {
  prompt: written(500, "Enter a question."),
  explanation: z.string().trim().max(500, "Use 500 characters or fewer."),
};

/** A question as the student writes it, with its answer. */
export const ownQuestionSchema = z.discriminatedUnion("type", [
  z.object({
    ...ownQuestionFields,
    type: z.literal("multiple_choice"),
    options: z
      .array(written(300, "Fill in this choice or remove it."))
      .min(OPTION_LIMITS.min, "Add at least two choices.")
      .max(OPTION_LIMITS.max, `Use at most ${OPTION_LIMITS.max} choices.`)
      .refine((options) => new Set(options).size === options.length, "Each choice must be different."),
    /** Position of the right choice. */
    correct: z.number("Mark the right choice.").int().min(0).max(OPTION_LIMITS.max - 1),
  }),
  z.object({
    ...ownQuestionFields,
    type: z.literal("true_false"),
    answer: z.enum(["True", "False"], "Choose True or False."),
  }),
  z.object({
    ...ownQuestionFields,
    type: z.literal("identification"),
    answer: written(200, "Enter the answer."),
    /** Other answers that count as right. */
    accepted: z.array(written(200, "Enter an answer.")).max(10, "Use at most 10 other answers."),
  }),
  z.object({
    ...ownQuestionFields,
    type: z.literal("short_answer"),
    answer: written(500, "Enter a full answer to compare with."),
  }),
]);

export const createOwnQuizSchema = newOwnSetSchema.extend({
  difficulty: difficultySchema,
  questions: z
    .array(
      ownQuestionSchema.refine((question) => question.type !== "multiple_choice" || question.correct < question.options.length, {
        path: ["correct"],
        message: "Mark the right choice.",
      }),
    )
    .min(1, "Add at least one question.")
    .max(OWN_QUIZ_MAX_QUESTIONS, `A quiz can have ${OWN_QUIZ_MAX_QUESTIONS} questions.`)
    .refine(
      (questions) =>
        questions.filter(({ type }) => type === "identification" || type === "short_answer").length <= OWN_QUIZ_MAX_WRITTEN,
      `Use at most ${OWN_QUIZ_MAX_WRITTEN} identification and short answer questions.`,
    ),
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
  timeZone: timeZoneSchema,
  answers: z
    .array(z.object({ questionId: idSchema, response: z.string().trim().max(RESPONSE_MAX_LENGTH) }))
    .max(Math.max(...QUIZ_SIZES, OWN_QUIZ_MAX_QUESTIONS)),
});

export const verdictSchema = z.enum(["correct", "partial", "incorrect"]);

export const attemptDetailSchema = attemptSchema.extend({
  quiz: z.object({
    id: idSchema,
    title: z.string(),
    own: z.boolean(),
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
      /** Empty when the student wrote the question without one. */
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
export type OwnQuestion = z.infer<typeof ownQuestionSchema>;
export type CreateOwnQuiz = z.infer<typeof createOwnQuizSchema>;
export type Quiz = z.infer<typeof quizSchema>;
export type QuizQuestion = z.infer<typeof quizQuestionSchema>;
export type QuizDetail = z.infer<typeof quizDetailSchema>;
export type SubmitAttempt = z.infer<typeof submitAttemptSchema>;
export type AttemptDetail = z.infer<typeof attemptDetailSchema>;
export type Verdict = z.infer<typeof verdictSchema>;
export type WeakTopic = z.infer<typeof weakTopicSchema>;
