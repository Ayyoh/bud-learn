import type { OwnQuestion } from "@budlearn/contracts";
import type { NewQuestion } from "./repository.ts";

const CONCEPT_MAX_LENGTH = 60;

/** A student doesn't name the idea a question tests, so the start of the question stands in for it. */
function conceptOf(prompt: string): string {
  const text = prompt.replace(/\s+/g, " ");
  return text.length <= CONCEPT_MAX_LENGTH ? text : `${text.slice(0, CONCEPT_MAX_LENGTH - 1).trimEnd()}…`;
}

/** A question the student wrote, in the form it is stored. Their choices keep the order they gave them. */
export function toStoredQuestion(question: OwnQuestion): NewQuestion {
  const { type, prompt, explanation } = question;
  const base = { type, prompt, explanation, concept: conceptOf(prompt), options: [], accepted: [], origin: null };
  switch (question.type) {
    case "multiple_choice":
      return { ...base, options: question.options, answer: question.options[question.correct] ?? "" };
    case "true_false":
      return { ...base, options: ["True", "False"], answer: question.answer };
    case "identification":
      return { ...base, answer: question.answer, accepted: question.accepted };
    case "short_answer":
      return { ...base, answer: question.answer };
  }
}
