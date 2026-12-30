import {
  deckDetailSchema,
  deckListSchema,
  dueAfter,
  type Flashcard,
  flashcardListSchema,
  flashcardSchema,
  NEW_CARD,
  nextSchedule,
  subjectListSchema,
} from "@budlearn/contracts";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it } from "vitest";
import { flashcard, flashcardReview } from "../src/infra/db/schema.ts";
import { createTestApp } from "./harness.ts";
import { createSet, createTestWriter, type Student } from "./study.ts";

const testApp = createTestApp();
const { db, close, signUp, send, removeUsers, authorScript } = testApp;
const { write } = createTestWriter(testApp);
const [ana, ben] = ["flashcards-ana@example.com", "flashcards-ben@example.com"] as const;

const card = (front: string) => ({ front, back: `Back of ${front}`, difficulty: "easy", passage: 0 });
beforeEach(async () => {
  await removeUsers(ana, ben);
  authorScript.reply = () => ({
    subject: "Biology",
    topic: "Cells",
    cards: [card("A"), card("B"), card("a"), { ...card("Empty"), back: " " }, card("C")],
  });
});
afterAll(close);

async function makeDeck(as: Student) {
  const id = await createSet(as, "/api/decks", { source: { kind: "custom", text: "Cells" }, count: 10 });
  await write(id);
  return getDeck(as, id);
}
const getDeck = async (as: Student, id: string) => deckDetailSchema.parse(await (await as("GET", `/api/decks/${id}`)).json());
const due = async (as: Student) => flashcardListSchema.parse(await (await as("GET", "/api/due-flashcards")).json());
const rate = async (as: Student, { id }: Flashcard, rating: string, reviewId: string = crypto.randomUUID()) =>
  flashcardSchema.parse(await (await as("POST", `/api/flashcards/${id}/reviews`, { id: reviewId, rating, timeZone: "UTC" })).json());

it("requires sign-in", async () => {
  const id = crypto.randomUUID();
  for (const [method, path] of [
    ["GET", "/decks"],
    ["POST", "/decks"],
    ["POST", "/decks/own"],
    ["POST", `/decks/${id}/cards`],
    ["PUT", `/flashcards/${id}`],
    ["GET", `/decks/${id}`],
    ["DELETE", `/decks/${id}`],
    ["POST", `/decks/${id}/retry`],
    ["GET", "/due-flashcards"],
    ["POST", `/flashcards/${id}/reviews`],
    ["DELETE", `/flashcards/${id}`],
  ] as const) {
    expect((await send(method, `/api${path}`)).status, path).toBe(401);
  }
});

it("writes a deck and schedules cards as they are reviewed", async () => {
  const as = await signUp(ana);
  const deck = await makeDeck(as);
  // Repeated and unfinished cards are left out.
  expect(deck.cards.map(({ front }) => front)).toEqual(["A", "B", "C"]);
  expect(deck).toMatchObject({ cardCount: 3, dueCount: 3, topic: { name: "Cells", subjectName: "Biology" } });
  const [first, second] = await due(as);
  if (!first || !second) throw new Error("Expected due cards");

  const reviewId = crypto.randomUUID();
  const good = await rate(as, first, "good", reviewId);
  expect(good).toMatchObject({ reviewCount: 1, missedCount: 0, schedule: { intervalDays: 1, streak: 1 } });
  // The same review sent twice counts once.
  expect(await rate(as, first, "good", reviewId)).toEqual(good);

  await rate(as, second, "again");
  const missed = await rate(as, second, "again");
  expect(missed).toMatchObject({ missedCount: 2, oftenMissed: true, schedule: { intervalDays: 0, streak: 0 } });
  expect((await due(as)).map(({ front }) => front)).toEqual(["C"]);
  expect(deckListSchema.parse(await (await as("GET", "/api/decks")).json())).toMatchObject([{ dueCount: 1 }]);
  expect(await db.select().from(flashcardReview).where(eq(flashcardReview.cardId, second.id))).toHaveLength(2);

  // Once its time comes, a card is due again.
  await db.update(flashcard).set({ dueAt: new Date(Date.now() - 1000) }).where(eq(flashcard.id, second.id));
  expect(await due(as)).toHaveLength(2);
});

it("counts extra practice without pushing a card further away", async () => {
  const as = await signUp(ana);
  const [first] = (await makeDeck(as)).cards;
  if (!first) throw new Error("Expected a card");
  const learned = await rate(as, first, "good");
  for (let round = 2; round <= 5; round += 1) {
    expect(await rate(as, first, "easy")).toMatchObject({ reviewCount: round, schedule: learned.schedule });
  }
  // Forgetting it still counts.
  expect(await rate(as, first, "again")).toMatchObject({ missedCount: 1, schedule: { intervalDays: 0, streak: 0 } });
});

it("lets a student write a deck, add to it and edit cards", async () => {
  const [as, asBen] = [await signUp(ana), await signUp(ben)];
  await makeDeck(as);
  const [subject] = subjectListSchema.parse(await (await as("GET", "/api/subjects")).json());
  const topicId = subject?.topics[0]?.id;
  const mine = (text: string) => ({ front: ` ${text}? `, back: `${text}!`, difficulty: "hard" });
  const id = await createSet(as, "/api/decks/own", { title: " My deck ", topicId, cards: [mine("One"), mine("Two")] });
  const deck = await getDeck(as, id);
  expect(deck).toMatchObject({ title: "My deck", own: true, status: "ready", dueCount: 2, topic: { name: "Cells" } });
  expect(deck.cards.map(({ front, back }) => [front, back])).toEqual([["One?", "One!"], ["Two?", "Two!"]]);
  expect(await rate(as, deck.cards[0] as Flashcard, "good")).toMatchObject({ reviewCount: 1 });

  // A new card goes last even after one was deleted.
  expect((await as("DELETE", `/api/flashcards/${deck.cards[0]?.id}`)).status).toBe(200);
  expect((await as("POST", `/api/decks/${id}/cards`, mine("Three"))).status).toBe(201);
  const cardPath = `/api/flashcards/${deck.cards[1]?.id}`;
  expect((await as("PUT", cardPath, { ...mine("Second"), difficulty: "easy" })).status).toBe(200);
  expect((await getDeck(as, id)).cards).toMatchObject([{ front: "Second?", difficulty: "easy" }, { front: "Three?" }]);

  for (const cards of [[], [{ ...mine("x"), back: " " }], Array.from({ length: 101 }, () => mine("x"))]) {
    expect((await as("POST", "/api/decks/own", { title: "Bad", topicId: null, cards })).status).toBe(400);
  }
  await db.insert(flashcard).values(Array.from({ length: 98 }, (_, index) => ({ setId: id, position: index + 10, front: "f", back: "b", difficulty: "easy" as const })));
  expect((await as("POST", `/api/decks/${id}/cards`, mine("Too many"))).status).toBe(409);

  // Another student can't reach any of it, or file a deck under someone else's topic.
  expect((await asBen("POST", `/api/decks/${id}/cards`, mine("x"))).status).toBe(404);
  expect((await asBen("PUT", cardPath, mine("x"))).status).toBe(404);
  expect((await asBen("POST", "/api/decks/own", { title: "Ben", topicId, cards: [mine("x")] })).status).toBe(404);
});

it("keeps each student's cards private", async () => {
  const [asAna, asBen] = [await signUp(ana), await signUp(ben)];
  const deck = await makeDeck(asAna);
  const cardPath = `/api/flashcards/${deck.cards[0]?.id}`;
  expect(await due(asBen)).toEqual([]);
  expect((await asBen("GET", `/api/decks/${deck.id}`)).status).toBe(404);
  expect((await asBen("DELETE", `/api/decks/${deck.id}`)).status).toBe(404);
  expect((await asBen("DELETE", cardPath)).status).toBe(404);
  expect((await asBen("POST", `${cardPath}/reviews`, { id: crypto.randomUUID(), rating: "good", timeZone: "UTC" })).status).toBe(404);

  expect((await asAna("DELETE", cardPath)).status).toBe(200);
  expect((await getDeck(asAna, deck.id)).cardCount).toBe(2);
  expect((await asAna("DELETE", `/api/decks/${deck.id}`)).status).toBe(200);
  expect(await due(asAna)).toEqual([]);
});

it("spaces reviews further apart each time a card is remembered", () => {
  let schedule = NEW_CARD;
  const gaps = ["good", "good", "good", "good"].map(() => (schedule = nextSchedule(schedule, "good")).intervalDays);
  expect(gaps).toEqual([1, 3, 8, 20]);
  expect(nextSchedule(schedule, "again")).toEqual({ intervalDays: 0, ease: 2.3, streak: 0 });
  // A better rating never means a shorter gap.
  for (const state of [NEW_CARD, { intervalDays: 1, ease: 1.3, streak: 1 }, { intervalDays: 3, ease: 1.3, streak: 2 }, schedule]) {
    const [again, hard, good, easy] = (["again", "hard", "good", "easy"] as const).map((rating) => nextSchedule(state, rating).intervalDays) as [number, number, number, number];
    expect(again).toBeLessThan(hard);
    expect(hard).toBeLessThanOrEqual(good);
    expect(good).toBeLessThan(easy);
  }
  let easiest = NEW_CARD;
  for (let review = 0; review < 50; review += 1) easiest = nextSchedule(easiest, "easy");
  expect(easiest).toMatchObject({ intervalDays: 365, ease: 3 });

  const now = new Date("2026-01-01T20:00:00Z");
  expect(dueAfter({ ...NEW_CARD, intervalDays: 0 }, now).toISOString()).toBe("2026-01-01T20:10:00.000Z");
  expect(dueAfter({ ...NEW_CARD, intervalDays: 1 }, now).toISOString()).toBe("2026-01-02T12:00:00.000Z");
});
