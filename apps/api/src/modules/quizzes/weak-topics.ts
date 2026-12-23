import type { TopicRef, Verdict, WeakTopic } from "@budlearn/contracts";
import { scorePercent } from "./grading.ts";

/** Recent answers say more about today than old ones do. */
const ANSWERS_PER_TOPIC = 20;
/** Fewer answers than this could just be bad luck. */
const MIN_ANSWERS = 4;
const WEAK_BELOW_PERCENT = 70;
const MAX_CONCEPTS = 4;
const MAX_TOPICS = 5;

export interface RecordedAnswer {
  topic: TopicRef;
  questionId: string;
  concept: string;
  verdict: Verdict;
}

/** Topics the student gets wrong most, from their answers, newest first. A retaken question counts once. */
export function findWeakTopics(answers: RecordedAnswer[]): WeakTopic[] {
  const seen = new Set<string>();
  const byTopic = new Map<string, RecordedAnswer[]>();
  for (const answer of answers) {
    if (seen.has(answer.questionId)) continue;
    seen.add(answer.questionId);
    const list = byTopic.get(answer.topic.id) ?? [];
    if (list.length < ANSWERS_PER_TOPIC) list.push(answer);
    byTopic.set(answer.topic.id, list);
  }
  return [...byTopic.values()]
    .flatMap((list) => {
      const [first] = list;
      const score = scorePercent(list.map(({ verdict }) => verdict));
      if (!first || list.length < MIN_ANSWERS || score >= WEAK_BELOW_PERCENT) return [];
      const missed = list.filter(({ verdict }) => verdict !== "correct").map(({ concept }) => concept);
      return [{ topic: first.topic, score, answered: list.length, concepts: [...new Set(missed)].slice(0, MAX_CONCEPTS) }];
    })
    .sort((a, b) => a.score - b.score)
    .slice(0, MAX_TOPICS);
}
