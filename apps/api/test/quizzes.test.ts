import {
  attemptDetailSchema,
  type CreateQuiz,
  notificationListSchema,
  quizDetailSchema,
  quizListSchema,
  subjectListSchema,
  weakTopicListSchema,
} from "@budlearn/contracts";
import { APICallError } from "ai";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { document, documentChunk, quizQuestion, studySet, user } from "../src/infra/db/schema.ts";
import { gradeExactly, normalizeAnswer, scorePercent } from "../src/modules/quizzes/grading.ts";
import { findWeakTopics, type RecordedAnswer } from "../src/modules/quizzes/weak-topics.ts";
import { planTypes } from "../src/modules/quizzes/writer.ts";
import { spread } from "../src/modules/study/material.ts";
import { createStudyRepository } from "../src/modules/study/repository.ts";
import { createTestApp } from "./harness.ts";
import { createSet, createTestWriter, type Student } from "./study.ts";

const testApp = createTestApp();
const { db, close, signUp, send, removeUsers, authorScript, authorModel, summaryModel, summaryScript } = testApp;
const { write } = createTestWriter(testApp);
const [ana, ben] = ["quizzes-ana@example.com", "quizzes-ben@example.com"] as const;

const draft = (type: string, question: string, extra: object) => ({
  type,
  concept: `About ${question}`,
  question,
  explanation: `Because of ${question}`,
  options: [],
  answer: "x",
  accepted: [],
  passage: 0,
  ...extra,
});
const choice = (question: string, extra: object = {}) =>
  draft("multiple_choice", question, { options: ["Red", "Green", "Blue", "Pink"], answer: "Green", ...extra });
const mixed = [
  choice("Leaf color?"),
  draft("true_false", "Plants breathe.", { answer: "true" }),
  draft("identification", "Sugar-making process?", { answer: "Photosynthesis", accepted: ["Photo synthesis"] }),
  draft("short_answer", "Why are leaves green?", { answer: "Chlorophyll reflects green light." }),
  choice("Sky color?", { answer: "Blue" }),
];
const quizOf = (questions: object[]) => ({ subject: "Biology", topic: "Plants", questions });
const request = (extra: Partial<CreateQuiz> = {}): CreateQuiz => ({
  source: { kind: "custom", text: "Plants" },
  focus: "",
  difficulty: "medium",
  types: ["multiple_choice", "true_false", "identification", "short_answer"],
  count: 5,
  ...extra,
});

beforeEach(async () => {
  await removeUsers(ana, ben);
  authorScript.reply = () => quizOf(mixed);
  authorModel.doGenerateCalls.length = 0;
  summaryModel.doGenerateCalls.length = 0;
  summaryScript.reply = () => "";
});
afterAll(close);

const getQuiz = async (as: Student, id: string) =>
  quizDetailSchema.parse(await (await as("GET", `/api/quizzes/${id}`)).json());
const newsOf = async (as: Student) => notificationListSchema.parse(await (await as("GET", "/api/notifications")).json());
async function makeQuiz(as: Student, extra: Partial<CreateQuiz> = {}) {
  const id = await createSet(as, "/api/quizzes", request(extra));
  await write(id);
  return getQuiz(as, id);
}
const submit = (as: Student, quizId: string, answers: object[], id: string = crypto.randomUUID()) =>
  as("POST", `/api/quizzes/${quizId}/attempts`, { id, answers, timeZone: "UTC" });
async function addDocument(email: string, contents: string[]) {
  const [owner] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
  if (!owner) throw new Error("No such student");
  const id = crypto.randomUUID();
  await db.insert(document).values({ id, userId: owner.id, name: "Lesson.pdf", format: "pdf", size: 1, status: "ready" });
  await db.insert(documentChunk).values(
    contents.map((content, position) => ({ documentId: id, position, page: position + 1, content, embedding: new Array<number>(384).fill(0.1) })),
  );
  return id;
}

it("requires sign-in", async () => {
  const id = crypto.randomUUID();
  for (const [method, path] of [
    ["GET", "/quizzes"],
    ["POST", "/quizzes"],
    ["POST", "/quizzes/own"],
    ["GET", "/weak-topics"],
    ["GET", `/quizzes/${id}`],
    ["DELETE", `/quizzes/${id}`],
    ["POST", `/quizzes/${id}/retry`],
    ["POST", `/quizzes/${id}/attempts`],
    ["GET", `/quiz-attempts/${id}`],
  ] as const) {
    expect((await send(method, `/api${path}`)).status, path).toBe(401);
  }
});

it("writes a quiz, hides the answers, grades it and files it under a topic", async () => {
  const as = await signUp(ana);
  const quiz = await makeQuiz(as);
  expect(quiz).toMatchObject({ status: "ready", title: "Plants", questionCount: 5, attemptCount: 0, bestScore: null });
  expect(quiz.topic).toMatchObject({ name: "Plants", subjectName: "Biology" });
  expect(subjectListSchema.parse(await (await as("GET", "/api/subjects")).json())[0]?.name).toBe("Biology");
  const raw = await (await as("GET", `/api/quizzes/${quiz.id}`)).text();
  for (const secret of ["Photosynthesis", "Chlorophyll", "Because of", "About "]) expect(raw).not.toContain(secret);

  summaryScript.reply = () =>
    JSON.stringify({ results: [{ number: 1, feedback: "You named the pigment.", verdict: "partial" }] });
  const responses = ["Green", "False", " photosynthesis. ", "Because of chlorophyll", "Blue"];
  const answers = quiz.questions.map(({ id }, index) => ({ questionId: id, response: responses[index] }));
  const attemptId = crypto.randomUUID();
  const response = await submit(as, quiz.id, answers, attemptId);
  expect(response.status).toBe(201);
  const attempt = attemptDetailSchema.parse(await response.json());
  expect(attempt.answers.map(({ verdict }) => verdict)).toEqual(["correct", "incorrect", "correct", "partial", "correct"]);
  expect(attempt.score).toBe(70);
  expect(attempt.answers[1]).toMatchObject({ correctAnswer: "True", explanation: "Because of Plants breathe." });
  expect(attempt.answers[3]?.feedback).toBe("You named the pigment.");
  // Only the one written answer went to the AI.
  expect(summaryModel.doGenerateCalls).toHaveLength(1);
  expect(JSON.stringify(summaryModel.doGenerateCalls[0]?.prompt)).not.toContain("Leaf color");

  // Sending it again records and grades nothing new.
  expect((await submit(as, quiz.id, answers, attemptId)).status).toBe(201);
  expect(summaryModel.doGenerateCalls).toHaveLength(1);
  expect(await getQuiz(as, quiz.id)).toMatchObject({ attemptCount: 1, bestScore: 70, attempts: [{ id: attemptId, score: 70 }] });
});

it("grades a quiz the student wrote themselves", async () => {
  const as = await signUp(ana);
  const common = { prompt: "Question?", explanation: "" };
  const pick = { ...common, type: "multiple_choice", options: ["a", " A "], correct: 1 };
  const own = { title: "Mine", topicId: null, difficulty: "hard" };
  const questions = [
    pick,
    { ...common, type: "true_false", answer: "False", explanation: "It just is." },
    { ...common, type: "identification", answer: "Mitochondria", accepted: ["Mitochondrion"] },
    { ...common, type: "short_answer", answer: "Because.", prompt: "Why ".repeat(30) },
  ];
  const quiz = await getQuiz(as, await createSet(as, "/api/quizzes/own", { ...own, questions }));
  expect(quiz).toMatchObject({ title: "Mine", own: true, status: "ready", difficulty: "hard", questionCount: 4, topic: null });
  expect(quiz.questions[0]?.options).toEqual(["a", "A"]);
  expect(authorModel.doGenerateCalls).toHaveLength(0);

  summaryScript.reply = () => JSON.stringify({ results: [{ number: 1, feedback: "Good.", verdict: "correct" }] });
  const responses = ["A", "True", "mitochondrion", "It is so"];
  const answers = quiz.questions.map(({ id }, index) => ({ questionId: id, response: responses[index] }));
  const attempt = attemptDetailSchema.parse(await (await submit(as, quiz.id, answers)).json());
  expect(attempt.answers.map(({ verdict }) => verdict)).toEqual(["correct", "incorrect", "correct", "correct"]);
  expect(attempt).toMatchObject({ score: 75, quiz: { own: true, documentId: null } });
  expect(attempt.answers[1]?.explanation).toBe("It just is.");
  expect(attempt.answers[3]?.concept).toHaveLength(60);

  for (const bad of [
    [],
    [{ ...pick, correct: 2 }],
    [{ ...pick, options: ["a", "a "] }],
    [{ ...pick, options: ["a"], correct: 0 }],
    [{ ...common, type: "true_false", answer: "Maybe" }],
    Array.from({ length: 16 }, () => questions[3]),
    Array.from({ length: 31 }, () => pick),
  ]) {
    expect((await as("POST", "/api/quizzes/own", { ...own, questions: bad })).status, JSON.stringify(bad).slice(0, 80)).toBe(400);
  }
});

it("counts unanswered questions as wrong without asking the AI", async () => {
  const as = await signUp(ana);
  const quiz = await makeQuiz(as);
  const attempt = attemptDetailSchema.parse(await (await submit(as, quiz.id, [])).json());
  expect(attempt.score).toBe(0);
  expect(attempt.answers).toHaveLength(5);
  expect(summaryModel.doGenerateCalls).toHaveLength(0);
});

it("records nothing when grading fails, so the student can try again", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const as = await signUp(ana);
  const quiz = await makeQuiz(as);
  const answers = quiz.questions.map(({ id }) => ({ questionId: id, response: "Something" }));
  summaryScript.reply = () => "not json";
  const response = await submit(as, quiz.id, answers);
  expect(response.status).toBe(503);
  expect(await response.text()).toContain("couldn't be checked");
  expect((await getQuiz(as, quiz.id)).attempts).toEqual([]);
});

it("keeps each student's quizzes private", async () => {
  const [asAna, asBen] = [await signUp(ana), await signUp(ben)];
  const quiz = await makeQuiz(asAna);
  const attemptId = crypto.randomUUID();
  await submit(asAna, quiz.id, [], attemptId);
  const documentId = await addDocument(ana, ["Private notes"]);

  expect(quizListSchema.parse(await (await asBen("GET", "/api/quizzes")).json())).toEqual([]);
  expect((await asBen("GET", `/api/quizzes/${quiz.id}`)).status).toBe(404);
  expect((await asBen("GET", `/api/quiz-attempts/${attemptId}`)).status).toBe(404);
  expect((await asBen("DELETE", `/api/quizzes/${quiz.id}`)).status).toBe(404);
  expect((await submit(asBen, quiz.id, [])).status).toBe(404);
  for (const source of [
    { kind: "document", documentId },
    { kind: "topic", topicId: quiz.topic?.id },
  ]) {
    expect((await asBen("POST", "/api/quizzes", { ...request(), source })).status).toBe(404);
  }
  // A deck route can't reach a quiz either.
  expect((await asAna("DELETE", `/api/decks/${quiz.id}`)).status).toBe(404);

  expect((await asAna("DELETE", `/api/quizzes/${quiz.id}`)).status).toBe(200);
  expect((await asAna("GET", `/api/quiz-attempts/${attemptId}`)).status).toBe(404);
});

it("writes from a document's passages and remembers where each question came from", async () => {
  const as = await signUp(ana);
  const documentId = await addDocument(ana, ["Leaves are green.", "The sky is blue."]);
  authorScript.reply = () =>
    quizOf([
      choice("One", { passage: 2 }),
      choice("Two", { passage: 9 }),
      choice("Three"),
      choice("Four"),
      choice("Five"),
    ]);
  const quiz = await makeQuiz(as, { source: { kind: "document", documentId }, types: ["multiple_choice"] });
  expect(quiz).toMatchObject({ title: "Lesson", document: { id: documentId }, coverage: null });
  expect(JSON.stringify(authorModel.doGenerateCalls[0]?.prompt)).toContain("The sky is blue.");
  const attempt = attemptDetailSchema.parse(await (await submit(as, quiz.id, [])).json());
  expect(attempt.answers[0]?.origin).toEqual({ documentId, documentName: "Lesson.pdf", page: 2, excerpt: "The sky is blue." });
  expect(attempt.answers[1]?.origin).toBeNull();
  expect(attempt.quiz.documentId).toBe(documentId);

  // The quiz and its results outlive the document.
  await db.delete(document).where(eq(document.id, documentId));
  expect(await getQuiz(as, quiz.id)).toMatchObject({ document: null, attemptCount: 1 });
});

it("samples long documents and says so", async () => {
  const as = await signUp(ana);
  const documentId = await addDocument(ana, Array.from({ length: 40 }, (_, index) => `Fact number ${index}.`));
  const quiz = await makeQuiz(as, { source: { kind: "document", documentId } });
  expect(quiz.coverage).toContain("parts from across it");
  const prompt = JSON.stringify(authorModel.doGenerateCalls[0]?.prompt);
  expect(prompt.match(/Fact number/g)).toHaveLength(11);
  expect(prompt).toContain("Fact number 36.");
});

it("drops questions that can't be answered fairly, and tries once more when too few are left", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const as = await signUp(ana);
  const bad = [
    choice("Answer missing from the choices?", { answer: "Purple" }),
    choice("Same choice twice?", { options: ["Green", "green", "Blue", "Pink"] }),
    draft("true_false", "Unclear.", { answer: "Maybe" }),
    draft("identification", "Too long?", { answer: "one two three four five six seven" }),
  ];
  let calls = 0;
  authorScript.reply = () => quizOf(calls++ === 0 ? [...bad, choice("Ok?")] : [...bad, ...mixed.slice(0, 3), choice("leaf color")]);
  const id = await createSet(as, "/api/quizzes", request());
  expect(await write(id)).toBe(2);
  const quiz = await getQuiz(as, id);
  expect(quiz.questions.map(({ prompt }) => prompt)).toEqual(["Leaf color?", "Plants breathe.", "Sugar-making process?"]);
  expect([...(quiz.questions[0]?.options ?? [])].sort()).toEqual(["Blue", "Green", "Pink", "Red"]);
});

it("explains a failed quiz and can try it again", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const as = await signUp(ana);
  authorScript.reply = () => {
    throw new APICallError({ message: "Limit reached: requests per day", url: "", requestBodyValues: {}, statusCode: 429, isRetryable: false });
  };
  const id = await createSet(as, "/api/quizzes", request());
  // The provider's own failures aren't asked again.
  expect(await write(id)).toBe(1);
  expect(await getQuiz(as, id)).toMatchObject({ status: "failed", error: expect.stringContaining("today's free AI quota") });
  expect((await submit(as, id, [])).status).toBe(404);
  expect(await newsOf(as)).toMatchObject([{ kind: "quiz_failed", targetId: id, detail: "Plants" }]);

  authorScript.reply = () => quizOf(mixed);
  expect((await as("POST", `/api/quizzes/${id}/retry`)).status).toBe(202);
  expect(await newsOf(as)).toEqual([]);
  await write(id);
  expect(await newsOf(as)).toMatchObject([{ kind: "quiz_ready", targetId: id, detail: "Plants", read: false }]);
  expect(await getQuiz(as, id)).toMatchObject({ status: "ready", error: null });
  expect((await as("POST", `/api/quizzes/${id}/retry`)).status).toBe(404);
  // Nothing leads to a quiz that is gone.
  await as("DELETE", `/api/quizzes/${id}`);
  expect(await newsOf(as)).toEqual([]);
});

it("checks requests and limits how many are written at once", async () => {
  const as = await signUp(ana);
  for (const wrong of [{ types: [] }, { count: 500 }, { source: { kind: "custom", text: " " } }, { difficulty: "evil" }]) {
    expect((await as("POST", "/api/quizzes", { ...request(), ...wrong })).status).toBe(400);
  }
  for (let made = 0; made < 3; made += 1) await createSet(as, "/api/quizzes", request());
  expect((await as("POST", "/api/quizzes", request())).status).toBe(429);
});

it("offers a set again only when its claim runs out", async () => {
  const as = await signUp(ana);
  const id = await createSet(as, "/api/quizzes", request());
  // The oldest in the queue, so claiming can't take another test file's set.
  await db.update(studySet).set({ availableAt: new Date(0) }).where(eq(studySet.id, id));
  const sets = createStudyRepository(db);
  expect(await sets.claim(60_000)).toMatchObject({ id, attempts: 1 });
  const [claimed] = await db.select().from(studySet).where(eq(studySet.id, id));
  expect(claimed?.availableAt.getTime()).toBeGreaterThan(Date.now() + 30_000);
  await sets.finish(id, { topicId: null, coverage: null }, async (tx) => {
    await tx.insert(quizQuestion).values({ setId: id, position: 0, type: "true_false", concept: "c", prompt: "p", options: [], answer: "True", accepted: [], explanation: "e" });
  });
  // A second worker finishing late adds nothing.
  await sets.finish(id, { topicId: null, coverage: null }, async () => {
    throw new Error("must not run");
  });
  expect((await getQuiz(as, id)).questionCount).toBe(1);
});

it("finds weak topics from recorded answers", async () => {
  const as = await signUp(ana);
  const weak = async () => weakTopicListSchema.parse(await (await as("GET", "/api/weak-topics")).json());
  const quiz = await makeQuiz(as);
  expect(await weak()).toEqual([]);
  await submit(as, quiz.id, [{ questionId: quiz.questions[0]?.id, response: "Green" }]);
  expect(await weak()).toMatchObject([{ topic: { name: "Plants" }, score: 20, answered: 5 }]);
});

it("judges topics by the latest answer to each question", () => {
  const topic = (id: string) => ({ id, name: id, subjectName: "S" });
  const answers = (id: string, verdicts: RecordedAnswer["verdict"][], prefix = id): RecordedAnswer[] =>
    verdicts.map((verdict, index) => ({ topic: topic(id), questionId: `${prefix}${index}`, concept: `c${index}`, verdict }));
  expect(
    findWeakTopics([
      ...answers("improved", ["correct", "correct", "correct", "correct"]),
      ...answers("improved", ["incorrect", "incorrect", "incorrect", "incorrect"]),
      ...answers("few", ["incorrect", "incorrect"]),
      ...answers("shaky", ["correct", "partial", "correct", "incorrect"]),
      ...answers("weak", ["incorrect", "incorrect", "incorrect", "correct"]),
    ]).map(({ topic: { id }, score, concepts }) => [id, score, concepts]),
  ).toEqual([
    ["weak", 25, ["c0", "c1", "c2"]],
    ["shaky", 63, ["c1", "c3"]],
  ]);
});

it("compares answers the way a fair teacher would", () => {
  const name = { id: "1", type: "identification", prompt: "", answer: "The Café", accepted: ["Coffee house"] } as const;
  const question = { ...name, accepted: [...name.accepted] };
  expect(gradeExactly(question, "  cafe. ")).toBe("correct");
  expect(gradeExactly(question, "COFFEE  HOUSE")).toBe("correct");
  expect(gradeExactly(question, "tea house")).toBeNull();
  expect(gradeExactly(question, "")).toBe("incorrect");
  // Signs and symbols carry meaning.
  expect(normalizeAnswer("-5")).not.toBe(normalizeAnswer("5"));
  expect(scorePercent(["correct", "partial", "incorrect"])).toBe(50);
  expect(planTypes(["multiple_choice", "true_false", "short_answer"], 5)).toBe("2 multiple_choice, 2 true_false, 1 short_answer");
  expect(spread([0, 1, 2, 3, 4, 5, 6, 7], 4)).toEqual([0, 2, 4, 6]);
});
