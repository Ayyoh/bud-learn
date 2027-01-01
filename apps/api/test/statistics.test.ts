import { statisticsSchema, subjectListSchema } from "@budlearn/contracts";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it } from "vitest";
import { flashcard, quizAttempt, studySet, user } from "../src/infra/db/schema.ts";
import { createTestApp } from "./harness.ts";
import { createSet, type Student } from "./study.ts";

const { db, close, signUp, send, removeUsers } = createTestApp();
const [ana, ben] = ["statistics-ana@example.com", "statistics-ben@example.com"] as const;
beforeEach(() => removeUsers(ana, ben));
afterAll(close);

const statistics = async (as: Student) => statisticsSchema.parse(await (await as("GET", "/api/statistics")).json());

it("counts only what the student has really done", async () => {
  expect((await send("GET", "/api/statistics")).status).toBe(401);
  const [asAna, asBen] = [await signUp(ana), await signUp(ben)];
  const empty = await statistics(asBen);
  expect(empty).toEqual({
    subjects: [],
    quizzes: { count: 0, attemptCount: 0, averageScore: null, bestScore: null, recent: [] },
    flashcards: { deckCount: 0, cardCount: 0, reviewCount: 0, rememberedPercent: null, knownCount: 0 },
    documentCount: 0,
    conversationCount: 0,
  });

  for (const name of ["Math", "Art"]) await asAna("POST", "/api/subjects", { name });
  const listSubjects = async () => subjectListSchema.parse(await (await asAna("GET", "/api/subjects")).json());
  const math = (await listSubjects()).find(({ name }) => name === "Math");
  for (const name of ["Algebra", "Geometry"]) await asAna("POST", `/api/subjects/${math?.id}/topics`, { name });
  const topicId = (await listSubjects()).find(({ name }) => name === "Math")?.topics[0]?.id;

  const question = { type: "true_false", prompt: "Q", explanation: "", answer: "True" };
  const quiz = (title: string, topicId: string | null | undefined) =>
    createSet(asAna, "/api/quizzes/own", { title, topicId, difficulty: "easy", questions: [question] });
  const [algebra, loose] = [await quiz("Algebra quiz", topicId), await quiz("Loose quiz", null)];
  const [owner] = await db.select({ id: user.id }).from(user).where(eq(user.email, ana));
  if (!owner) throw new Error("No such student");
  const attempt = (setId: string, score: number, day: number) =>
    ({ id: crypto.randomUUID(), setId, userId: owner.id, score, completedAt: new Date(Date.UTC(2026, 0, day)) });
  await db.insert(quizAttempt).values([attempt(algebra, 50, 1), attempt(algebra, 75, 2), attempt(loose, 100, 3)]);

  const card = { front: "F", back: "B", difficulty: "easy" };
  const deck = await createSet(asAna, "/api/decks/own", { title: "Deck", topicId: null, cards: [card, card, card] });
  const cards = await db.select({ id: flashcard.id }).from(flashcard).where(eq(flashcard.setId, deck));
  const rate = (index: number, rating: string) =>
    asAna("POST", `/api/flashcards/${cards[index]?.id}/reviews`, { id: crypto.randomUUID(), rating, timeZone: "UTC" });
  await rate(0, "good");
  await rate(1, "again");
  await rate(1, "good");
  await rate(2, "again");
  // Still being written, so not a deck yet.
  await db.insert(studySet).values({ userId: owner.id, kind: "deck", title: "Unfinished", source: { kind: "custom", text: "x" }, focus: "", count: 10 });

  const result = await statistics(asAna);
  expect(result.subjects.map(({ name, topicCount, averageScore }) => [name, topicCount, averageScore])).toEqual([
    ["Art", 0, null],
    ["Math", 2, 63],
  ]);
  expect(result.quizzes).toMatchObject({ count: 2, attemptCount: 3, averageScore: 75, bestScore: 100 });
  expect(result.quizzes.recent.map(({ title, score }) => [title, score])).toEqual([
    ["Loose quiz", 100],
    ["Algebra quiz", 75],
    ["Algebra quiz", 50],
  ]);
  expect(result.flashcards).toEqual({ deckCount: 1, cardCount: 3, reviewCount: 4, rememberedPercent: 50, knownCount: 2 });
  expect(await statistics(asBen)).toEqual(empty);
});
