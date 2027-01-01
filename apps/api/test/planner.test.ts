import {
  addDays,
  calendarSchema,
  type CreateSchedule,
  createdSchema,
  daysBetween,
  noteListSchema,
  progressSchema,
  SCHEDULE_COLORS,
  subjectListSchema,
  type TaskInput,
  type TopicProgress,
} from "@budlearn/contracts";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { flashcard, studyTask } from "../src/infra/db/schema.ts";
import { pickColor } from "../src/modules/planner/repository.ts";
import { planStudyDays } from "../src/modules/planner/schedule.ts";
import { dayIn } from "../src/core/days.ts";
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
const inDays = (count: number) => addDays(today(), count);
type AiSchedule = Extract<CreateSchedule, { by: "ai" }>;
const aiSchedule = (extra: Partial<AiSchedule> = {}): AiSchedule => ({
  by: "ai",
  startDate: today(),
  endDate: inDays(6),
  goal: "Pass algebra",
  minutesPerDay: 30,
  timeZone,
  ...extra,
});
const step = (extra: Partial<TaskInput> = {}): TaskInput =>
  ({ date: today(), time: null, activity: "study", focus: "read chapter 1", minutes: 20, topicId: null, ...extra });
const task = (extra: object) =>
  ({ day: 1, activity: "learn", topic: 1, focus: "factoring", minutes: 10, ...extra });

const getProgress = async (as: Student) =>
  progressSchema.parse(await (await as("GET", `/api/progress?timeZone=${timeZone}`)).json());
async function getCalendar(as: Student, from = inDays(-7), to = inDays(20)) {
  const response = await as("GET", `/api/calendar?${new URLSearchParams({ from, to, timeZone })}`);
  expect(response.status).toBe(200);
  return calendarSchema.parse(await response.json());
}
async function create(as: Student, schedule: CreateSchedule) {
  const response = await as("POST", "/api/schedules", schedule);
  expect(response.status).toBe(201);
  return createdSchema.parse(await response.json()).id;
}
const own = (extra: Partial<Extract<CreateSchedule, { by: "own" }>> = {}): CreateSchedule =>
  ({ by: "own", title: "My week", startDate: today(), endDate: inDays(2), tasks: [step()], ...extra });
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
  await as("POST", `/api/quizzes/${id}/attempts`, { id: crypto.randomUUID(), answers, timeZone });
}
async function addDeck(as: Student, topicId: string | null, size: number) {
  const card = { front: "F", back: "B", difficulty: "easy" };
  const id = await createSet(as, "/api/decks/own", { title: "Deck", topicId, cards: Array(size).fill(card) });
  return db.select({ id: flashcard.id }).from(flashcard).where(eq(flashcard.setId, id));
}
const rate = (as: Student, id: string | undefined, rating: string) =>
  as("POST", `/api/flashcards/${id}/reviews`, { id: crypto.randomUUID(), rating, timeZone });

it("keeps calendars and progress private", async () => {
  const range = new URLSearchParams({ from: today(), to: today(), timeZone });
  for (const path of [`calendar?${range}`, "progress?timeZone=UTC", "reminders"]) {
    expect((await send("GET", `/api/${path}`)).status).toBe(401);
  }
  const [asAna, asBen] = [await signUp(ana), await signUp(ben)];
  expect((await asAna("GET", "/api/progress?timeZone=Mars/Base")).status).toBe(400);
  expect((await asAna("GET", "/api/calendar?from=2026-01-01&to=2026-12-31&timeZone=UTC")).status).toBe(400);
  const topicId = await addTopic(asAna, "Math", "Algebra");
  const scheduleId = await create(asAna, own({ tasks: [step({ topicId })] }));
  await asAna("POST", "/api/notes", { date: today(), text: "Bring calculator", time: null });
  const before = await getCalendar(asAna);
  const [taskId, noteId] = [before.tasks[0]?.id, before.notes[0]?.id];

  expect(await getCalendar(asBen)).toEqual({ schedules: [], tasks: [], notes: [] });
  const note = { date: today(), text: "x", time: null };
  const attempts: [string, string, unknown?][] = [
    ["POST", `/api/schedules/${scheduleId}/tasks`, step()],
    ["POST", `/api/schedules/${scheduleId}/replan`, { timeZone }],
    ["DELETE", `/api/schedules/${scheduleId}`],
    ["PUT", `/api/study-tasks/${taskId}`, step()],
    ["PATCH", `/api/study-tasks/${taskId}`, { done: true, timeZone }],
    ["DELETE", `/api/study-tasks/${taskId}`],
    ["PUT", `/api/notes/${noteId}`, note],
    ["POST", `/api/notes/${noteId}/dismiss`],
    ["DELETE", `/api/notes/${noteId}`],
  ];
  for (const [method, path, body] of attempts) expect([path, (await asBen(method, path, body)).status]).toEqual([path, 404]);
  expect((await asBen("POST", "/api/schedules", own({ tasks: [step({ topicId })] }))).status).toBe(400);
  expect(await getCalendar(asAna)).toEqual(before);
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

it("lets AI plan only real topics, days and time, and keeps what is done or the student's own", async () => {
  const as = await signUp(ana);
  const algebra = await addTopic(as, "Math", "Algebra");
  await takeQuiz(as, algebra, 4, 1);
  await addDeck(as, null, 6);
  authorScript.reply = () => ({
    title: "Algebra prep",
    newTopics: [{ subject: "math", name: "Functions" }],
    tasks: [
      task({ minutes: 500 }),
      task({ focus: "no time left" }),
      task({ day: 2, activity: "quiz", minutes: 1 }),
      task({ day: 2, activity: "quiz", focus: "a repeat" }),
      task({ day: 2, topic: 2, focus: "what a function is" }),
      task({ day: 2, topic: 2, focus: "reading a graph", minutes: 5 }),
      task({ day: 3, topic: 99 }),
      task({ day: 40 }),
    ],
  });
  const id = await create(as, aiSchedule({ startDate: inDays(-1) }));
  expect(JSON.stringify(authorModel.doGenerateCalls[0]?.prompt)).toContain("Math > Algebra: weak (25%); missed: Q1, Q2, Q3");
  const first = await getCalendar(as);
  expect(first.schedules).toMatchObject([
    { id, title: "Algebra prep", request: { goal: "Pass algebra", minutesPerDay: 30 }, taskCount: 5, doneCount: 0, outdated: null },
  ]);
  expect(
    first.tasks.map(({ date, activity, focus, minutes, reason, topic }) => [date, activity, focus, minutes, reason, topic?.name]),
  ).toEqual([
    [today(), "review", "6 flashcards", 5, "Best remembered if you see them again now", undefined],
    [today(), "learn", "factoring", 25, "You're at 25% on this topic", "Algebra"],
    [inDays(1), "quiz", "factoring", 5, "You're at 25% on this topic", "Algebra"],
    [inDays(1), "learn", "what a function is", 10, "New topic for your goal", "Functions"],
    [inDays(1), "learn", "reading a graph", 5, "New topic for your goal", "Functions"],
  ]);

  expect((await as("PATCH", `/api/study-tasks/${first.tasks[1]?.id}`, { done: true, timeZone })).status).toBe(200);
  expect((await getProgress(as)).completedTasks).toBe(1);
  await as("POST", `/api/schedules/${id}/tasks`, step({ date: inDays(1), time: "09:00", minutes: 25 }));
  await as("PUT", `/api/study-tasks/${first.tasks[2]?.id}`, step({ date: inDays(2), focus: "my version" }));
  await takeQuiz(as, algebra, 4, 4);
  expect((await getCalendar(as)).schedules[0]?.outdated).toBe("progress");

  authorScript.reply = () => ({ title: "Ignored", newTopics: [], tasks: [task({ day: 1, focus: "next steps", minutes: 30 })] });
  expect((await as("POST", `/api/schedules/${id}/replan`, { timeZone })).status).toBe(200);
  const updated = await getCalendar(as);
  expect(updated.schedules).toMatchObject([{ title: "Algebra prep", outdated: null }]);
  // Today has 5 minutes left after the finished lesson, which the flashcards take, so the first free day is tomorrow.
  expect(updated.tasks.map(({ date, time, focus, minutes, done }) => [date, time, focus, minutes, done])).toEqual([
    [today(), null, "6 flashcards", 5, false],
    [today(), null, "factoring", 25, true],
    [inDays(1), "09:00", "read chapter 1", 25, false],
    [inDays(1), null, "next steps", 5, false],
    [inDays(2), null, "my version", 20, false],
  ]);
});

it("gives every schedule its own color, and doesn't plan the same flashcards twice", async () => {
  const as = await signUp(ana);
  await addTopic(as, "Math", "Algebra");
  await addDeck(as, null, 6);
  authorScript.reply = () => ({ title: "Plan", newTopics: [], tasks: [task({})] });
  await create(as, aiSchedule({ endDate: today() }));
  await create(as, aiSchedule({ startDate: inDays(1), endDate: inDays(2) }));
  await Promise.all([create(as, own()), create(as, own())]);
  const { schedules, tasks } = await getCalendar(as);
  expect(new Set(schedules.map(({ color }) => color)).size).toBe(4);
  expect(tasks.filter(({ activity }) => activity === "review")).toHaveLength(1);

  await as("DELETE", `/api/schedules/${schedules[0]?.id}`);
  const left = await getCalendar(as);
  expect(left.schedules).toHaveLength(3);
  expect(left.tasks.some(({ scheduleId }) => scheduleId === schedules[0]?.id)).toBe(false);
});

it("says when steps were missed", async () => {
  const as = await signUp(ana);
  await addTopic(as, "Math", "Algebra");
  authorScript.reply = () => ({ title: "Plan", newTopics: [], tasks: [task({})] });
  await create(as, aiSchedule());
  const [first] = (await getCalendar(as)).tasks;
  await db.update(studyTask).set({ date: inDays(-1) }).where(eq(studyTask.id, first?.id ?? ""));
  expect((await getCalendar(as)).schedules[0]?.outdated).toBe("missed");
});

it("refuses what can't be scheduled, and saves nothing when AI fails", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const as = await signUp(ana);
  const status = async (schedule: object) => (await as("POST", "/api/schedules", schedule)).status;
  expect(await status(aiSchedule({ goal: "" }))).toBe(400);
  expect(await status(aiSchedule({ startDate: inDays(-3), endDate: inDays(-1) }))).toBe(400);
  expect(await status(aiSchedule({ endDate: inDays(14) }))).toBe(400);
  expect(await status(own({ endDate: inDays(-1) }))).toBe(400);
  expect(await status(own({ endDate: inDays(31), tasks: [] }))).toBe(400);
  expect(await status(own({ tasks: [step({ date: inDays(5) })] }))).toBe(400);
  authorScript.reply = () => ({ title: "", newTopics: [], tasks: [] });
  expect(await status(aiSchedule())).toBe(503);
  expect((await getCalendar(as)).schedules).toEqual([]);

  const id = await create(as, own({ startDate: inDays(-3), endDate: today() }));
  expect((await as("POST", `/api/schedules/${id}/replan`, { timeZone })).status).toBe(404);
  expect((await as("POST", `/api/schedules/${id}/tasks`, step({ date: inDays(1) }))).status).toBe(400);
  const taskId = (await getCalendar(as)).tasks[0]?.id;
  expect((await as("PUT", `/api/study-tasks/${taskId}`, step({ date: inDays(1) }))).status).toBe(404);
  expect((await as("DELETE", `/api/study-tasks/${taskId}`)).status).toBe(200);
  expect((await getCalendar(as)).tasks).toEqual([]);
});

it("keeps notes on their days and reminders until they are dismissed", async () => {
  const as = await signUp(ana);
  const reminders = async () => noteListSchema.parse(await (await as("GET", "/api/reminders")).json());
  expect((await as("POST", "/api/notes", { date: today(), text: " ", time: null })).status).toBe(400);
  await as("POST", "/api/notes", { date: today(), text: "Buy paper", time: null });
  await as("POST", "/api/notes", { date: today(), text: "Call Sam", time: "08:30" });
  expect((await getCalendar(as)).notes.map(({ text }) => text)).toEqual(["Call Sam", "Buy paper"]);
  const [reminder] = await reminders();
  expect(await reminders()).toMatchObject([{ text: "Call Sam", time: "08:30", dismissed: false }]);

  await as("POST", `/api/notes/${reminder?.id}/dismiss`);
  expect(await reminders()).toEqual([]);
  await as("PUT", `/api/notes/${reminder?.id}`, { date: inDays(1), text: "Call Sam", time: "10:00" });
  expect(await reminders()).toMatchObject([{ date: inDays(1), time: "10:00" }]);
  await as("DELETE", `/api/notes/${reminder?.id}`);
  expect((await getCalendar(as)).notes.map(({ text }) => text)).toEqual(["Buy paper"]);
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
  authorScript.reply = () => ({ title: "Plan", newTopics: [], tasks: [task({})] });
  await create(as, aiSchedule());
  const prompt = await ask();
  expect(prompt).toContain("Math > Algebra: 25% mastery, from 4 quiz answers");
  expect(prompt).toContain("learn: factoring (Algebra)");
});

it("sets aside review time without crowding out learning", () => {
  const plan = (cardDays: string[], minutesUsed = new Map<string, number>(), reviewedThrough: string | null = null) =>
    planStudyDays({ dates: ["2026-06-01", "2026-06-03"], minutesPerDay: 30, minutesUsed, cardDays, reviewedThrough }).map(
      ({ date, dueCards, reviewMinutes, freeMinutes }) => [date, dueCards, reviewMinutes, freeMinutes],
    );
  const cards = [...Array<string>(300).fill("2026-05-01"), "2026-06-02", "2026-06-20"];
  expect(plan(cards)).toEqual([
    ["2026-06-01", 300, 15, 15],
    ["2026-06-03", 1, 5, 25],
  ]);
  expect(plan(cards, undefined, "2026-06-01")).toEqual([
    ["2026-06-01", 0, 0, 30],
    ["2026-06-03", 1, 5, 25],
  ]);
  expect(plan([], new Map([["2026-06-01", 30]]))).toEqual([["2026-06-03", 0, 0, 30]]);
});

it("reuses a color only once all are taken, starting with the oldest", () => {
  const all = Array.from({ length: SCHEDULE_COLORS }, (_, color) => ({ color, endDate: addDays("2026-06-20", -color) }));
  expect(pickColor([])).toBe(0);
  expect(pickColor(all.filter(({ color }) => color !== 4))).toBe(4);
  expect(pickColor(all)).toBe(SCHEDULE_COLORS - 1);
});

it("counts days across months", () => {
  expect(daysBetween("2026-12-30", "2027-01-02")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
  expect(daysBetween("2026-12-30", "2026-12-29")).toEqual([]);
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
