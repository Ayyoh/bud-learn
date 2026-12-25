import type { QuestionType } from "@budlearn/contracts";

/** Holds every kind's fields at once, so switching kinds and back loses nothing. */
export interface DraftQuestion {
  key: string;
  type: QuestionType;
  prompt: string;
  explanation: string;
  options: string[];
  correct: number | null;
  truth: string;
  answer: string;
  /** Separated by commas. */
  accepted: string;
}

export const newQuestion = (type: QuestionType = "multiple_choice"): DraftQuestion => ({
  key: crypto.randomUUID(),
  type,
  prompt: "",
  explanation: "",
  options: ["", "", "", ""],
  correct: null,
  truth: "",
  answer: "",
  accepted: "",
});

/** What the API expects for this kind of question. Unchecked, so the shared rules can point out what is missing. */
export function toQuestionInput({ type, prompt, explanation, options, correct, truth, answer, accepted }: DraftQuestion) {
  const base = { type, prompt, explanation };
  switch (type) {
    case "multiple_choice":
      return { ...base, options, correct };
    case "true_false":
      return { ...base, answer: truth };
    case "identification":
      return { ...base, answer, accepted: accepted.split(",").map((text) => text.trim()).filter(Boolean) };
    case "short_answer":
      return { ...base, answer };
  }
}

export function withoutOption(question: DraftQuestion, index: number): DraftQuestion {
  const { options, correct } = question;
  return {
    ...question,
    options: options.filter((_, other) => other !== index),
    correct: correct === null || correct === index ? null : correct > index ? correct - 1 : correct,
  };
}
