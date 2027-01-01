import type { Progress, TopicProgress, TopicRef } from "@budlearn/contracts";
import { latestAnswersByTopic, missedConcepts, type RecordedAnswer, verdictPoints } from "../quizzes/index.ts";

/** Students judge their own flashcards, so a card says less than a graded answer. */
const CARD_WEIGHT = 0.5;
/** Less evidence than four answers could just be luck. */
const MIN_EVIDENCE = 4;
/** A subject is broader than a topic, so it takes more to say how well it is known. */
const MIN_SUBJECT_EVIDENCE = 8;
const MIN_TIMES_MISSED = 2;
const MAX_MISUNDERSTOOD = 5;

export interface ReviewedCards {
  topicId: string;
  reviewed: number;
  /** Remembered the last time they came up. */
  known: number;
}

/** Everything that says how well a topic is known, with how much of it there is. */
function evidenceFor(topics: TopicRef[], answers: RecordedAnswer[], cards: ReviewedCards[]) {
  const answersOf = latestAnswersByTopic(answers);
  const cardsOf = new Map(cards.map((row) => [row.topicId, row]));
  return topics.map((topic) => {
    const latest = answersOf.get(topic.id) ?? [];
    const { reviewed, known } = cardsOf.get(topic.id) ?? { reviewed: 0, known: 0 };
    return {
      topic,
      latest,
      reviewed,
      evidence: latest.length + reviewed * CARD_WEIGHT,
      points: latest.reduce((sum, { verdict }) => sum + verdictPoints[verdict], 0) + known * CARD_WEIGHT,
    };
  });
}

/** How well the student knows each subject, best first. Leaves out those with too little to go on. */
export function measureSubjects(topics: TopicRef[], answers: RecordedAnswer[], cards: ReviewedCards[]) {
  const subjects = new Map<string, { evidence: number; points: number }>();
  for (const { topic, evidence, points } of evidenceFor(topics, answers, cards)) {
    const sum = subjects.get(topic.subjectName) ?? { evidence: 0, points: 0 };
    subjects.set(topic.subjectName, { evidence: sum.evidence + evidence, points: sum.points + points });
  }
  return [...subjects]
    .filter(([, { evidence }]) => evidence >= MIN_SUBJECT_EVIDENCE)
    .map(([name, { evidence, points }]) => ({ name, score: Math.round((points / evidence) * 100) }))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

/** How well the student knows each topic: weakest first, then topics without a score. */
export function measureTopics(topics: TopicRef[], answers: RecordedAnswer[], cards: ReviewedCards[]): TopicProgress[] {
  return evidenceFor(topics, answers, cards)
    .map(({ topic, latest, reviewed, evidence, points }) => ({
      topic,
      score: evidence >= MIN_EVIDENCE ? Math.round((points / evidence) * 100) : null,
      answered: latest.length,
      cardsReviewed: reviewed,
      concepts: missedConcepts(latest),
    }))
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
