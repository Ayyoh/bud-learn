import { deckListSchema, documentListSchema, quizListSchema, subjectListSchema } from "@budlearn/contracts";
import { afterAll, beforeEach, expect, it } from "vitest";
import { document } from "../src/infra/db/schema.ts";
import { createTestApp } from "./harness.ts";
import { createSet, type Student } from "./study.ts";

const { db, close, signUp, send, removeUsers } = createTestApp();
const [ana, ben] = ["ordering-ana@example.com", "ordering-ben@example.com"] as const;
beforeEach(() => removeUsers(ana, ben));
afterAll(close);

const get = async (as: Student, path: string): Promise<unknown> => (await as("GET", `/api/${path}`)).json();
const subjects = async (as: Student) => subjectListSchema.parse(await get(as, "subjects"));
const names = async (as: Student) => (await subjects(as)).map(({ name }) => name);
const card = { front: "Q", back: "A", difficulty: "medium" };
const addDeck = (as: Student, title: string) => createSet(as, "/api/decks/own", { title, topicId: null, cards: [card] });
const addQuiz = (as: Student, title: string) =>
  createSet(as, "/api/quizzes/own", {
    title,
    topicId: null,
    difficulty: "easy",
    questions: [{ type: "true_false", prompt: "P", explanation: "", answer: "True" }],
  });

it("keeps subjects in the student's order, with new ones first", async () => {
  const as = await signUp(ana);
  for (const name of ["Art", "Biology", "Chemistry"]) await as("POST", "/api/subjects", { name });
  const [art, biology, chemistry] = (await subjects(as)).map(({ id }) => id);
  const missing = "0190a0b0-0000-7000-8000-000000000001";
  expect((await as("PUT", "/api/order/subjects", { ids: [chemistry, missing, art, biology] })).status).toBe(200);
  expect(await names(as)).toEqual(["Chemistry", "Art", "Biology"]);
  await as("POST", "/api/subjects", { name: "Drama" });
  expect(await names(as)).toEqual(["Drama", "Chemistry", "Art", "Biology"]);
});

it("sorts documents, quizzes and decks apart from each other", async () => {
  const as = await signUp(ana);
  const userId = (await db.query.user.findFirst({ where: (user, { eq }) => eq(user.email, ana) }))?.id ?? "";
  const documents = ["a", "b", "c"].map((name) => ({ id: crypto.randomUUID(), userId, name, format: "text" as const, size: 1 }));
  await db.insert(document).values(documents);
  const quizzes = [await addQuiz(as, "Q1"), await addQuiz(as, "Q2")];
  const decks = [await addDeck(as, "D1"), await addDeck(as, "D2")];
  const deckIds = async () => deckListSchema.parse(await get(as, "decks")).map(({ id }) => id);
  const newestFirst = decks.toReversed();
  expect(await deckIds()).toEqual(newestFirst);

  // A deck's id sent with the quizzes changes nothing about the decks.
  await as("PUT", "/api/order/quizzes", { ids: [...quizzes, decks[0]] });
  expect(quizListSchema.parse(await get(as, "quizzes")).map(({ id }) => id)).toEqual(quizzes);
  expect(await deckIds()).toEqual(newestFirst);
  await as("PUT", "/api/order/decks", { ids: decks });
  expect(await deckIds()).toEqual(decks);
  const wanted = [documents[1]?.id, documents[2]?.id, documents[0]?.id];
  await as("PUT", "/api/order/documents", { ids: wanted });
  expect(documentListSchema.parse(await get(as, "documents")).map(({ id }) => id)).toEqual(wanted);
});

it("only lets students sort their own lists", async () => {
  const [asAna, asBen] = [await signUp(ana), await signUp(ben)];
  for (const name of ["Art", "Biology"]) await asAna("POST", "/api/subjects", { name });
  const ids = (await subjects(asAna)).map(({ id }) => id).toReversed();
  expect((await send("PUT", "/api/order/subjects", { ids })).status).toBe(401);
  await asBen("PUT", "/api/order/subjects", { ids });
  expect(await names(asAna)).toEqual(["Art", "Biology"]);
  expect((await asAna("PUT", "/api/order/users", { ids })).status).toBe(404);
  expect((await asAna("PUT", "/api/order/subjects", { ids: ["x"] })).status).toBe(400);
});
