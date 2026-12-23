import type { Progress, TopicProgress, TopicRef } from "@budlearn/contracts";
import { verdictPoints } from "../quizzes/grading.ts";
import { latestAnswersByTopic, missedConcepts, type RecordedAnswer } from "../quizzes/weak-topics.ts";

/** Students judge their own flashcards, so a card says less than a graded answer. */
const CARD_WEIGHT = 0.5;
/** Less evidence than four answers could just be luck. */
const MIN_EVIDENCE = 4;
const MIN_TIMES_MISSED = 2;
const MAX_MISUNDERSTOOD = 5;

export interface ReviewedCards {
  topicId: string;
  reviewed: number;
  /** Remembered the last time they came up. */
  known: number;
}

/** How well the student knows each topic: weakest first, then topics without a score. */
export function measureTopics(topics: TopicRef[], answers: RecordedAnswer[], cards: ReviewedCards[]): TopicProgress[] {
  const answersOf = latestAnswersByTopic(answers);
  const cardsOf = new Map(cards.map((row) => [row.topicId, row]));
  return topics
    .map((topic) => {
      const latest = answersOf.get(topic.id) ?? [];
      const { reviewed, known } = cardsOf.get(topic.id) ?? { reviewed: 0, known: 0 };
      const evidence = latest.length + reviewed * CARD_WEIGHT;
      const points = latest.reduce((sum, { verdict }) => sum + verdictPoints[verdict], 0) + known * CARD_WEIGHT;
      return {
        topic,
        score: evidence >= MIN_EVIDENCE ? Math.round((points / evidence) * 100) : null,
        answered: latest.length,
        cardsReviewed: reviewed,
        concepts: missedConcepts(latest),
      };
    })
    .sort((a, b) => (a.score ?? 101) - (b.score ?? 101));
}

/** Ideas the student has missed more than once, and still missed the last time. Expects the newest answers first. */
export function findMisunderstood(answers: RecordedAnswer[]): Progress["misunderstood"] {
  const ideas = new Map<string, Progress["misunderstood"][number] & { learned: boolean }>();
  for (const { topic, concept, verdict } of answers) {
    const key = `${topic.id} ${concept.trim().toLowerCase()}`;
    const idea = ideas.get(key) ?? { topic, concept, missed: 0, answered: 0, learned: verdict === "correct" };
    idea.answered += 1;
    if (verdict !== "correct") idea.missed += 1;
    ideas.set(key, idea);
  }
  return [...ideas.values()]
    .filter(({ learned, missed }) => !learned && missed >= MIN_TIMES_MISSED)
    .sort((a, b) => b.missed - a.missed)
    .slice(0, MAX_MISUNDERSTOOD)
    .map(({ topic, concept, missed, answered }) => ({ topic, concept, missed, answered }));
}
