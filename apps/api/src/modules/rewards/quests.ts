import { createHash } from "node:crypto";
import type { QuestMetric } from "@budlearn/contracts";

interface QuestGoal {
  metric: QuestMetric;
  target: number;
}

/** One is picked from each group, so a day always mixes quizzes, flashcards and something else. */
const POOL: QuestGoal[][] = [
  [
    { metric: "quizzes", target: 1 },
    { metric: "goodQuizzes", target: 1 },
    { metric: "rightAnswers", target: 5 },
    { metric: "rightAnswers", target: 10 },
  ],
  [
    { metric: "cards", target: 5 },
    { metric: "cards", target: 10 },
    { metric: "cards", target: 15 },
  ],
  [
    { metric: "tasks", target: 1 },
    { metric: "xp", target: 40 },
    { metric: "xp", target: 60 },
  ],
];

/** The same three all day for one student, without having to save them. */
export function questsFor(userId: string, date: string): QuestGoal[] {
  const hash = createHash("sha256").update(`${userId} ${date}`).digest();
  return POOL.flatMap((group, index) => group[(hash[index] ?? 0) % group.length] ?? []);
}
