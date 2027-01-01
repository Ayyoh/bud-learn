import type { QuestionType, Verdict } from "@budlearn/contracts";

export const typeLabels: Record<QuestionType, string> = {
  multiple_choice: "Multiple choice",
  true_false: "True or false",
  identification: "Identification",
  short_answer: "Short answer",
};
export const verdictLabels: Record<Verdict, string> = {
  correct: "Correct",
  partial: "Partly correct",
  incorrect: "Not quite",
};
export const questionsLabel = (count: number) => (count === 1 ? "1 question" : `${count} questions`);
