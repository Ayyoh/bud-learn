import { type Difficulty, type Origin, questionTypes, type QuestionType } from "@budlearn/contracts";
import { z } from "zod";
import type { ConfiguredModel } from "../../ai/models.ts";
import { quizQuestion } from "../../infra/db/schema.ts";
import {
  filingFields,
  passageField,
  UnusableOutputError,
  type Writer,
  WRITING_RULES,
  writeStructured,
} from "../study/writer.ts";
import { normalizeAnswer } from "./grading.ts";

/** Fewer usable questions than this share of what was asked for isn't worth showing. */
const MIN_USABLE = 0.6;
const ANSWER_MAX_WORDS = 6;

const quizOutput = z.object({
  ...filingFields,
  questions: z.array(
    z.object({
      type: z.enum(questionTypes),
      concept: z.string().describe("The idea being tested, in 1 to 5 words"),
      question: z.string(),
      // Before the answer, so the model works it out before committing to one.
      explanation: z
        .string()
        .describe(
          'Teaches the student the fact or reasoning behind the answer in one or two sentences, such as "Ice floats because it is less dense than water." Never says where the fact came from.',
        ),
      options: z.array(z.string()),
      answer: z.string(),
      accepted: z.array(z.string()),
      passage: passageField,
    }),
  ),
});
type DraftQuestion = z.infer<typeof quizOutput>["questions"][number];

const typeRules: Record<QuestionType, string> = {
  multiple_choice:
    'multiple_choice: "options" has 4 different choices with exactly one right, all believable and of similar length. "answer" repeats the right choice word for word. Never use "all of the above", "none of the above" or letters. "accepted" is empty.',
  true_false:
    'true_false: "question" is a statement that is clearly true or clearly false. Mix both. "answer" is exactly "True" or "False". "options" and "accepted" are empty.',
  identification: `identification: "question" describes something the student must name. "answer" is that name in plain words, at most ${ANSWER_MAX_WORDS}, never a formula. "accepted" lists other correct names, spellings and abbreviations. "options" is empty.`,
  short_answer:
    'short_answer: "question" asks the student to explain something in one or two sentences. "answer" is a model answer with every point needed for full marks and nothing beyond what was taught. "options" and "accepted" are empty.',
};

const difficultyRules: Record<Difficulty, string> = {
  easy: "Easy: check basic facts, terms and definitions.",
  medium: "Medium: check understanding, by comparing ideas, explaining causes or applying one idea.",
  hard: "Hard: check deeper thinking, with new situations, several steps or common misconceptions. Stay fair and unambiguous.",
};

/** Splits the total as evenly as it goes, earlier kinds first. */
export function planTypes(types: QuestionType[], count: number): string {
  return types
    .map((type, index) => ({ type, share: Math.floor(count / types.length) + (index < count % types.length ? 1 : 0) }))
    .filter(({ share }) => share > 0)
    .map(({ type, share }) => `${share} ${type}`)
    .join(", ");
}

function shuffle<T>(items: T[]): T[] {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other] as T, shuffled[index] as T];
  }
  return shuffled;
}

/** The question in the form it is stored, or null when it couldn't be answered or graded fairly. */
function checkQuestion(draft: DraftQuestion) {
  const [prompt, concept, explanation, answer] = [draft.question, draft.concept, draft.explanation, draft.answer].map(
    (text) => text.trim(),
  ) as [string, string, string, string];
  if (!prompt || !concept || !explanation || !answer) return null;
  const base = { type: draft.type, prompt, concept, explanation, answer, options: [] as string[], accepted: [] as string[] };
  switch (draft.type) {
    case "multiple_choice": {
      const options = draft.options.map((option) => option.trim()).filter(Boolean);
      const distinct = new Set(options.map((option) => option.toLowerCase())).size === options.length;
      const right = options.find((option) => option === answer) ?? options.find((option) => option.toLowerCase() === answer.toLowerCase());
      // Models tend to put the right choice in the same place.
      return distinct && options.length >= 3 && right ? { ...base, answer: right, options: shuffle(options) } : null;
    }
    case "true_false": {
      const value = /^(true|false)\.?$/i.exec(answer)?.[1]?.toLowerCase();
      return value ? { ...base, answer: value === "true" ? "True" : "False", options: ["True", "False"] } : null;
    }
    case "identification": {
      const accepted = draft.accepted.map((text) => text.trim()).filter(Boolean);
      return answer.split(/\s+/).length <= ANSWER_MAX_WORDS ? { ...base, accepted } : null;
    }
    case "short_answer":
      return base;
  }
}

export type NewQuestion = NonNullable<ReturnType<typeof checkQuestion>> & { origin: Origin };

export function createQuizWriter(model: ConfiguredModel): Writer {
  return async (job, material) => {
    const types = job.questionTypes ?? ["multiple_choice"];
    const instructions = `You write quizzes that help a student find out what they really understand.
Write exactly ${job.count} questions: ${planTypes(types, job.count)}.
${difficultyRules[job.difficulty ?? "medium"]}
Kinds of question:
${types.map((type) => `- ${typeRules[type]}`).join("\n")}
${WRITING_RULES}
- Every question must have one clear answer. Work it out in "explanation" first and check it before giving "answer".
- Never let one question give away the answer to another.`;
    const output = await writeStructured(model, quizOutput, instructions, material.prompt);

    const seen = new Set<string>();
    const questions: NewQuestion[] = [];
    for (const draft of output.questions) {
      const question = types.includes(draft.type) ? checkQuestion(draft) : null;
      const key = normalizeAnswer(draft.question);
      if (!question || seen.has(key)) continue;
      seen.add(key);
      questions.push({ ...question, origin: material.originOf(draft.passage) });
    }
    const kept = questions.slice(0, job.count);
    if (kept.length < Math.ceil(job.count * MIN_USABLE)) {
      throw new UnusableOutputError(`Only ${kept.length} of ${job.count} questions were usable.`);
    }
    return {
      subject: output.subject,
      topic: output.topic,
      save: async (tx) => {
        await tx.insert(quizQuestion).values(kept.map((question, position) => ({ ...question, position, setId: job.id })));
      },
    };
  };
}
