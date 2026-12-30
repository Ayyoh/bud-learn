import { GOOD_SCORE, SCORE_MIN_QUESTIONS, XP } from "@budlearn/contracts";
import type { Earned } from "../rewards/index.ts";
import type { GradedAnswer } from "./grading.ts";

/** What a graded attempt is worth. A quiz counts as finished once at least half of it was answered. */
export function earnedBy(quizId: string, score: number, answers: GradedAnswer[]): Earned[] {
  const earned = answers.flatMap(({ questionId: id, verdict }): Earned[] => {
    if (verdict === "correct") return [{ kind: "answer", id, xp: XP.rightAnswer, counts: "rightAnswers" }];
    if (verdict === "partial") return [{ kind: "answer", id, xp: XP.partialAnswer, counts: null }];
    return [];
  });
  if (answers.filter(({ response }) => response).length * 2 >= answers.length) {
    earned.push({ kind: "quiz", id: quizId, xp: 0, counts: "quizzes" });
  }
  if (answers.length >= SCORE_MIN_QUESTIONS) {
    if (score >= GOOD_SCORE) earned.push({ kind: "good_quiz", id: quizId, xp: 0, counts: "goodQuizzes" });
    if (score === 100) earned.push({ kind: "perfect_quiz", id: quizId, xp: 0, counts: "perfectQuizzes" });
  }
  return earned;
}
