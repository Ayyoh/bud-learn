import { type MakePlan, planSchema, progressSchema, subjectListSchema, type TopicProgress } from "@budlearn/contracts";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { flashcard, studyTask } from "../src/infra/db/schema.ts";
import { planStudyDays } from "../src/modules/planner/schedule.ts";
import { addDays, dayIn, weekdayOf } from "../src/modules/progress/days.ts";
import { findMisunderstood, measureTopics } from "../src/modules/progress/mastery.ts";
import type { RecordedAnswer } from "../src/modules/quizzes/weak-topics.ts";
import { createTestApp } from "./harness.ts";
import { createSet, type Student } from "./study.ts";

const { db, close, signUp, send, removeUsers, authorScript, authorModel, tutorModel } = createTestApp();
const [ana, ben] = ["planner-ana@example.com", "planner-ben@example.com"] as const;
beforeEach(async () => {
  await removeUsers(ana, ben);
  authorModel.doGenerateCalls.length = 0;
  tutorModel.doStreamCalls.length = 0;
});
afterAll(close);

const timeZone = "Asia/Manila";
const today = () => dayIn(timeZone)(new Date());
const settings: MakePlan = { goal: "Pass algebra", minutesPerDay: 30, weekdays: [0, 1, 2, 3, 4, 5, 6], timeZone };
const task = (extra: object) =>
  ({ day: 1, activity: "learn", topic: 1, newSubject: "", newTopic: "", focus: "factoring", minutes: 10, ...extra });

const getProgress = async (as: Student) =>
  progressSchema.parse(await (await as("GET", `/api/progress?timeZone=${timeZone}`)).json());
const getPlan = async (as: Student) =>
  planSchema.nullable().parse(await (await as("GET", `/api/plan?timeZone=${timeZone}`)).json());
async function makePlan(as: Student, extra: Partial<MakePlan> = {}) {
  const response = await as("PUT", "/api/plan", { ...settings, ...extra });
  expect(response.status).toBe(200);
  return planSchema.parse(await response.json());
}
async function addTopic(as: Student, subject: string, name: string) {
  await as("POST", "/api/subjects", { name: subject });
  const list = async () => subjectListSchema.parse(await (await as("GET", "/api/subjects")).json());
  const id = (await list()).find((row) => row.name === subject)?.id;
  await as("POST", `/api/subjects/${id}/topics`, { name });
  const topic = (await list()).flatMap(({ topics }) => topics).find((row) => row.name === name);
  if (!topic) throw new Error("No topic");
  return topic.id;
}
/** Takes a quiz of true or false questions, answering the given number of them right. */
async function takeQuiz(as: Student, topicId: string, questions: number, right: number) {
  const id = await createSet(as, "/api/quizzes/own", {
    title: "Quiz",
    topicId,
    difficulty: "easy",
    questions: Array.from({ length: questions }, (_, n) => ({ type: "true_false", prompt: `Q${n}`, explanation: "", answer: "True" })),
  });
  const quiz = (await (await as("GET", `/api/quizzes/${id}`)).json()) as { questions: { id: string }[] };
  const answers = quiz.questions.map((question, n) => ({ questionId: question.id, response: n < right ? "True" : "False" }));
  await as("POST", `/api/quizzes/${id}/attempts`, { id: crypto.randomUUID(), answers });
}
async function addDeck(as: Student, topicId: string | null, size: number) {
  const card = { front: "F", back: "B", difficulty: "easy" };
  const id = await createSet(as, "/api/decks/own", { title: "Deck", topicId, cards: Array(size).fill(card) });
  return db.select({ id: flashcard.id }).from(flashcard).where(eq(flashcard.setId, id));
}
const rate = (as: Student, id: string | undefined, rating: string) =>
  as("POST", `/api/flashcards/${id}/reviews`, { id: crypto.randomUUID(), rating });

it("keeps plans and progress private", async () => {
  for (const path of ["progress", "plan"]) {
    expect((await send("GET", `/api/${path}?timeZone=UTC`)).status).toBe(401);
  }
  const [asAna, asBen] = [await signUp(ana), await signUp(ben)];
  expect((await asAna("GET", "/api/progress?timeZone=Mars/Base")).status).toBe(400);
  await addTopic(asAna, "Math", "Algebra");
  authorScript.reply = () => ({ tasks: [task({})] });
  const plan = await makePlan(asAna);
  expect(await getPlan(asBen)).toBeNull();
  expect((await asBen("PATCH", `/api/plan/tasks/${plan.tasks[0]?.id}`, { done: true })).status).toBe(404);
  expect((await getProgress(asBen)).topics).toEqual([]);
});

it("measures progress from recorded work", async () => {
  const as = await signUp(ana);
  const algebra = await addTopic(as, "Math", "Algebra");
  await addTopic(as, "Math", "Geometry");
  await takeQuiz(as, algebra, 4, 2);
  const cards = await addDeck(as, algebra, 2);
  await rate(as, cards[0]?.id, "good");
  await rate(as, cards[1]?.id, "again");
  await rate(as, cards[1]?.id, "again");

  const progress = await getProgress(as);
  expect(progress.topics.map(({ topic, ...rest }) => [topic.name, rest])).toEqual([
    ["Algebra", { score: 50, answered: 4, cardsReviewed: 2, concepts: ["Q2", "Q3"] }],
    ["Geometry", { score: null, answered: 0, cardsReviewed: 0, concepts: [] }],
  ]);
  expect(progress.days).toHaveLength(28);
  expect(progress.days.at(-1)).toEqual({ date: today(), answers: 4, reviews: 3, messages: 0 });
  expect(progress.missedCards).toMatchObject([{ id: cards[1]?.id, missedCount: 2, reviewCount: 2 }]);
});

it("plans only real topics, days and time, and keeps what is done", async () => {
  const as = await signUp(ana);
  const algebra = await addTopic(as, "Math", "Algebra");
  await takeQuiz(as, algebra, 4, 1);
  await addDeck(as, null, 6);
  authorScript.reply = () => ({
    tasks: [
      task({ minutes: 500 }),
      task({ focus: "no time left" }),
      task({ day: 2, activity: "quiz", minutes: 1 }),
      task({ day: 2, activity: "quiz", focus: "a repeat" }),
      task({ day: 2, topic: 0, newSubject: "math", newTopic: "Functions", focus: "what a function is" }),
      task({ day: 3, topic: 99 }),
      task({ day: 40 }),
    ],
  });
  const plan = await makePlan(as);
  expect(JSON.stringify(authorModel.doGenerateCalls[0]?.prompt)).toContain("Math > Algebra: weak (25%); missed: Q1, Q2, Q3");
  expect(plan.tasks.map(({ date, activity, focus, minutes, reason, topic }) => [date, activity, focus, minutes, reason, topic?.name])).toEqual([
    [today(), "review", "6 flashcards", 5, "Best remembered if you see them again now", undefined],
    [today(), "learn", "factoring", 25, "You're at 25% on this topic", "Algebra"],
    [addDays(today(), 1), "quiz", "factoring", 5, "You're at 25% on this topic", "Algebra"],
    [addDays(today(), 1), "learn", "what a function is", 10, "New topic for your goal", "Functions"],
  ]);
  expect(plan.outdated).toBeNull();

  const done = plan.tasks[1];
  expect((await as("PATCH", `/api/plan/tasks/${done?.id}`, { done: true })).status).toBe(200);
  expect((await getProgress(as)).completedTasks).toBe(1);
  await takeQuiz(as, algebra, 4, 4);
  expect((await getPlan(as))?.outdated).toBe("progress");

  authorScript.reply = () => ({ tasks: [task({ day: 2, focus: "next steps" })] });
  const updated = await makePlan(as);
  expect(updated.tasks.map(({ focus, done }) => [focus, done])).toEqual([
    ["6 flashcards", false],
    ["factoring", true],
    ["next steps", false],
  ]);
  expect(updated.outdated).toBeNull();
});

it("says when a plan was missed or has run out", async () => {
  const as = await signUp(ana);
  await addTopic(as, "Math", "Algebra");
  authorScript.reply = () => ({ tasks: [task({}), task({ day: 2 })] });
  const [first, second] = (await makePlan(as)).tasks;
  await db.update(studyTask).set({ date: addDays(today(), -1) }).where(eq(studyTask.id, first?.id ?? ""));
  expect(await getPlan(as)).toMatchObject({ outdated: "missed", tasks: [{ id: first?.id }, { id: second?.id }] });
  await db.update(studyTask).set({ date: addDays(today(), -1), completedAt: new Date() }).where(eq(studyTask.id, second?.id ?? ""));
  expect(await getPlan(as)).toMatchObject({ outdated: "finished", tasks: [{ id: first?.id }] });
});

it("keeps the old plan when a new one can't be made", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const as = await signUp(ana);
  expect((await as("PUT", "/api/plan", { ...settings, goal: "" })).status).toBe(400);
  expect((await as("PUT", "/api/plan", { ...settings, weekdays: [] })).status).toBe(400);
  await addTopic(as, "Math", "Algebra");
  authorScript.reply = () => ({ tasks: [task({})] });
  const plan = await makePlan(as);
  authorScript.reply = () => ({ tasks: [] });
  expect((await as("PUT", "/api/plan", { ...settings, goal: "Other" })).status).toBe(503);
  expect(await getPlan(as)).toEqual(plan);
});

it("tells the tutor what the records say", async () => {
  const as = await signUp(ana);
  const algebra = await addTopic(as, "Math", "Algebra");
  const ask = async () => {
    const message = { conversationId: crypto.randomUUID(), messageId: crypto.randomUUID(), text: "What should I study?" };
    await (await as("POST", "/api/tutor/messages", message)).text();
    return JSON.stringify(tutorModel.doStreamCalls.at(-1)?.prompt);
  };
  expect(await ask()).toContain("No quiz or flashcard results yet.");
  await takeQuiz(as, algebra, 4, 1);
  authorScript.reply = () => ({ tasks: [task({})] });
  await makePlan(as);
  const prompt = await ask();
  expect(prompt).toContain("Math > Algebra: 25% mastery, from 4 quiz answers");
  expect(prompt).toContain("learn: factoring (Algebra)");
});

it("sets aside review time without crowding out learning", () => {
  const plan = (cardDays: string[], minutesDoneToday = 0) =>
    planStudyDays({
      settings: { goal: "", minutesPerDay: 30, weekdays: [1, 3] },
      today: "2026-06-01",
      minutesDoneToday,
      cardDays,
    }).map(({ date, dueCards, reviewMinutes, freeMinutes }) => [date, dueCards, reviewMinutes, freeMinutes]);
  expect(weekdayOf("2026-06-01")).toBe(1);
  expect(plan([...Array(300).fill("2026-05-01"), "2026-06-02", "2026-06-20"])).toEqual([
    ["2026-06-01", 300, 15, 15],
    ["2026-06-03", 1, 5, 25],
  ]);
  expect(plan([], 30)).toEqual([["2026-06-03", 0, 0, 30]]);
});

it("uses the student's own calendar day", () => {
  const evening = new Date("2026-01-01T20:00:00Z");
  expect(dayIn("Asia/Manila")(evening)).toBe("2026-01-02");
  expect(dayIn("America/New_York")(evening)).toBe("2026-01-01");
});

it("needs enough evidence, and drops ideas that have been learned", () => {
  const topic = { id: "t", name: "T", subjectName: "S" };
  const answer = (questionId: string, concept: string, verdict: RecordedAnswer["verdict"]): RecordedAnswer =>
    ({ topic, questionId, concept, verdict });
  const score = (answers: RecordedAnswer[], reviewed = 0, known = 0): TopicProgress["score"] | undefined =>
    measureTopics([topic], answers, [{ topicId: "t", reviewed, known }])[0]?.score;
  const three = ["a", "b", "c"].map((id) => answer(id, id, "correct"));
  expect(score(three)).toBeNull();
  expect(score(three, 2, 0)).toBe(75);
  expect(score([], 8, 4)).toBe(50);
  expect(
    findMisunderstood([
      answer("1", "Learned", "correct"),
      answer("2", "Stuck", "partial"),
      answer("1", "Learned", "incorrect"),
      answer("1", "Learned", "incorrect"),
      answer("3", "stuck", "incorrect"),
      answer("4", "Once", "incorrect"),
    ]).map(({ concept, missed, answered }) => [concept, missed, answered]),
  ).toEqual([["Stuck", 2, 2]]);
});
