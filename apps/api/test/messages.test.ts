import {
  addedSetSchema,
  DIRECT_MESSAGES_PER_MINUTE,
  DIRECT_MESSAGES_SHOWN,
  directChatListSchema,
  directChatSchema,
  sharedSetListSchema,
} from "@budlearn/contracts";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it } from "vitest";
import { conversation, directMessage, message, quizAttempt, unlockedAchievement, user } from "../src/infra/db/schema.ts";
import { createTestApp } from "./harness.ts";
import { createSet, type Student } from "./study.ts";

const { db, close, signUp, removeUsers } = createTestApp();
const [ana, ben, cy] = ["messages-ana@example.com", "messages-ben@example.com", "messages-cy@example.com"] as const;
beforeEach(() => removeUsers(ana, ben, cy));
afterAll(close);

const json = async (response: Response | Promise<Response>) => (await response).json();
const status = async (response: Response | Promise<Response>) => (await response).status;
const chatsOf = async (as: Student) => directChatListSchema.parse(await json(as("GET", "/api/messages")));
const chatWith = async (as: Student, username: string, before?: number | null) =>
  directChatSchema.parse(await json(as("GET", `/api/messages/${username}${before ? `?before=${before}` : ""}`)));
const send = (as: Student, username: string, text: string, id = crypto.randomUUID()) =>
  status(as("POST", `/api/messages/${username}`, { id, text }));

async function join(email: string, username: string) {
  const as = await signUp(email);
  await as("PUT", "/api/username", { username });
  const [row] = await db.select().from(user).where(eq(user.email, email));
  return { as, id: row?.id as string };
}
async function joinFriends() {
  const [a, b] = [await join(ana, "m_ana"), await join(ben, "m_ben")];
  await a.as("PUT", "/api/friends/m_ben");
  await b.as("PUT", "/api/friends/m_ana");
  return [a, b] as const;
}

it("passes messages between friends and counts what is unread", async () => {
  const [a, b] = await joinFriends();
  const id = crypto.randomUUID();
  expect(await send(a.as, "m_ben", "  Hi Ben!  ", id)).toBe(201);
  // Tried again after a lost connection.
  expect(await send(a.as, "M_Ben", "Hi Ben!", id)).toBe(201);
  expect(await send(a.as, "m_ben", "Ready for the exam?")).toBe(201);
  expect(await send(a.as, "m_ben", "   ")).toBe(400);
  expect(await send(a.as, "m_ana", "Me")).toBe(409);

  expect(await chatsOf(b.as)).toMatchObject([{ person: { username: "m_ana" }, unread: 2, last: { mine: false, text: "Ready for the exam?", set: null } }]);
  expect(await chatsOf(a.as)).toMatchObject([{ person: { username: "m_ben" }, unread: 0, last: { mine: true } }]);
  expect(await chatWith(b.as, "m_ana")).toMatchObject({ canWrite: true, earlier: null, messages: [{ mine: false, text: "Hi Ben!" }, { text: "Ready for the exam?" }] });
  // Looking doesn't read them by itself, and the sender can't read them for the other one.
  await a.as("POST", "/api/messages/m_ben/read");
  expect((await chatsOf(b.as))[0]?.unread).toBe(2);
  expect(await status(b.as("POST", "/api/messages/m_ana/read"))).toBe(200);
  expect((await chatsOf(b.as))[0]?.unread).toBe(0);
});

it("keeps strangers out, and hides everything after a block", async () => {
  const [a, b] = await joinFriends();
  const c = await join(cy, "m_cy");
  expect(await send(c.as, "m_ana", "Hello?")).toBe(409);
  expect(await send(c.as, "m_nobody", "Hello?")).toBe(404);
  await send(a.as, "m_ben", "Hi");
  expect((await chatWith(c.as, "m_ana")).messages).toEqual([]);
  expect(await chatsOf(c.as)).toEqual([]);

  // What was said stays readable for those who are no longer friends.
  await a.as("DELETE", "/api/friends/m_ben");
  expect(await send(b.as, "m_ana", "Why?")).toBe(409);
  expect(await chatWith(b.as, "m_ana")).toMatchObject({ canWrite: false, messages: [{ text: "Hi" }] });
  expect(await chatsOf(b.as)).toHaveLength(1);

  await a.as("PUT", "/api/blocks/m_ben");
  for (const [as, other] of [[a.as, "m_ben"], [b.as, "m_ana"]] as const) {
    expect(await chatsOf(as)).toEqual([]);
    expect(await status(as("GET", `/api/messages/${other}`))).toBe(404);
    expect(await status(as("POST", `/api/messages/${other}/read`))).toBe(404);
  }
  await a.as("DELETE", "/api/blocks/m_ben");
  expect(await chatsOf(a.as)).toHaveLength(1);
});

it("shows a long chat in parts, and slows down floods", async () => {
  const [a, b] = await joinFriends();
  const total = DIRECT_MESSAGES_SHOWN + 5;
  const longAgo = new Date(Date.now() - 3_600_000);
  await db.insert(directMessage).values(
    Array.from({ length: total }, (_, index) => ({ id: crypto.randomUUID(), userId: index % 2 ? a.id : b.id, toId: index % 2 ? b.id : a.id, text: `${index}`, createdAt: longAgo })),
  );
  const latest = await chatWith(a.as, "m_ben");
  expect(latest.messages.map(({ text }) => Number(text))).toEqual(Array.from({ length: DIRECT_MESSAGES_SHOWN }, (_, index) => index + 5));
  const before = await chatWith(a.as, "m_ben", latest.earlier);
  expect(before.messages.map(({ text }) => text)).toEqual(["0", "1", "2", "3", "4"]);
  expect(before.earlier).toBeNull();
  expect(await status(a.as("GET", "/api/messages/m_ben?before=x"))).toBe(200);

  const answers = await Promise.all(Array.from({ length: DIRECT_MESSAGES_PER_MINUTE + 3 }, (_, index) => send(a.as, "m_ben", `Flood ${index}`)));
  expect(answers.filter((code) => code === 201)).toHaveLength(DIRECT_MESSAGES_PER_MINUTE);
  expect(answers.filter((code) => code === 429)).toHaveLength(3);
});

it("shows a quiz or deck in the chat, and what became of it", async () => {
  const [a, b] = await joinFriends();
  const setId = await createSet(a.as, "/api/decks/own", { title: "Cells", topicId: null, cards: [{ front: "a", back: "b", difficulty: "easy" }] });
  const share = () => status(a.as("POST", "/api/shares", { to: { username: "m_ben" }, item: { type: "deck", id: setId } }));
  expect(await share()).toBe(201);
  // It is waiting for them already, so it isn't said twice.
  await share();
  expect(await chatsOf(b.as)).toMatchObject([{ unread: 1, last: { text: "", set: { kind: "deck", title: "Cells" } } }]);
  const [shared] = sharedSetListSchema.parse(await json(b.as("GET", "/api/shared-sets")));
  const setIn = async (as: Student, username: string) => (await chatWith(as, username)).messages.map(({ set }) => set);
  expect(await setIn(b.as, "m_ana")).toMatchObject([{ kind: "deck", title: "Cells", score: null, added: false, canAdd: false, sharedId: shared?.id }]);
  expect(await setIn(a.as, "m_ben")).toMatchObject([{ kind: "deck", title: "Cells", added: false, sharedId: null }]);

  expect(await status(b.as("POST", `/api/shared-sets/${shared?.id}/add`))).toBe(201);
  expect(await setIn(b.as, "m_ana")).toMatchObject([{ added: true, sharedId: null }]);
  expect(await setIn(a.as, "m_ben")).toMatchObject([{ added: true }]);
  // Its owner can delete it without leaving a hole in the chat.
  await a.as("DELETE", `/api/decks/${setId}`);
  expect(await setIn(b.as, "m_ana")).toMatchObject([{ title: "Cells", added: true }]);
});

const messagesOf = async (as: Student, username: string) => (await chatWith(as, username)).messages;

it("takes back a message for both, with the deck in it", async () => {
  const [a, b] = await joinFriends();
  const id = crypto.randomUUID();
  await send(a.as, "m_ben", "Oops", id);
  await b.as("PUT", `/api/sent-messages/${id}/reaction`, { face: "wow" });
  expect(await status(b.as("DELETE", `/api/sent-messages/${id}`))).toBe(404);
  expect(await status(a.as("DELETE", `/api/sent-messages/${id}`))).toBe(200);
  expect(await messagesOf(b.as, "m_ana")).toMatchObject([{ id, text: "", deleted: true, reactions: [] }]);
  expect(await chatsOf(b.as)).toMatchObject([{ unread: 0, last: { deleted: true, text: "" } }]);
  expect(await status(b.as("PUT", `/api/sent-messages/${id}/reaction`, { face: "sad" }))).toBe(404);

  const setId = await createSet(a.as, "/api/decks/own", { title: "Cells", topicId: null, cards: [{ front: "a", back: "b", difficulty: "easy" }] });
  await a.as("POST", "/api/shares", { to: { username: "m_ben" }, item: { type: "deck", id: setId } });
  const [, card] = await messagesOf(a.as, "m_ben");
  await a.as("DELETE", `/api/sent-messages/${card?.id}`);
  expect(sharedSetListSchema.parse(await json(b.as("GET", "/api/shared-sets")))).toEqual([]);
});

it("puts one face of each student on a message, and keeps strangers' away", async () => {
  const [a, b] = await joinFriends();
  const c = await join(cy, "m_cy");
  const id = crypto.randomUUID();
  await send(a.as, "m_ben", "I passed!", id);
  const react = (as: Student, face: string | null) => status(as("PUT", `/api/sent-messages/${id}/reaction`, { face }));
  expect(await react(b.as, "love")).toBe(200);
  expect(await react(b.as, "laugh")).toBe(200);
  expect(await react(a.as, "laugh")).toBe(200);
  expect(await react(c.as, "sad")).toBe(404);
  expect(await react(b.as, "angry")).toBe(400);
  expect((await messagesOf(b.as, "m_ana"))[0]?.reactions).toEqual([{ face: "laugh", count: 2, mine: true }]);
  await react(b.as, null);
  expect((await messagesOf(b.as, "m_ana"))[0]?.reactions).toEqual([{ face: "laugh", count: 1, mine: false }]);
});

it("says what was seen, only between students who both show it", async () => {
  const [a, b] = await joinFriends();
  await send(a.as, "m_ben", "Hi");
  const seenBy = async () => (await messagesOf(a.as, "m_ben"))[0]?.seenBy;
  expect(await seenBy()).toBe(0);
  await b.as("POST", "/api/messages/m_ana/read");
  expect(await seenBy()).toBe(1);
  expect((await messagesOf(b.as, "m_ana"))[0]?.seenBy).toBe(0);
  for (const as of [a.as, b.as]) {
    await as("PUT", "/api/username/seen", { showSeen: false });
    expect(await seenBy()).toBe(0);
    await as("PUT", "/api/username/seen", { showSeen: true });
  }
  expect(await seenBy()).toBe(1);
});

it("shares results, answers and achievements, and only the student's own", async () => {
  const [a, b] = await joinFriends();
  const share = (as: Student, username: string, item: object) => status(as("POST", "/api/shares", { to: { username }, item }));
  const quizId = await createSet(a.as, "/api/quizzes/own", {
    title: "Cells",
    topicId: null,
    difficulty: "easy",
    questions: [{ type: "true_false", prompt: "Cells are alive.", answer: "True", explanation: "" }],
  });
  const attemptId = crypto.randomUUID();
  await db.insert(quizAttempt).values({ id: attemptId, setId: quizId, userId: a.id, score: 80 });
  expect(await share(b.as, "m_ana", { type: "result", attemptId })).toBe(404);
  expect(await share(a.as, "m_ben", { type: "result", attemptId })).toBe(201);
  const [result] = await messagesOf(b.as, "m_ana");
  expect(result?.set).toMatchObject({ kind: "quiz", title: "Cells", score: 80 });
  // Taking the challenge gives them the quiz.
  const added = addedSetSchema.parse(await json(b.as("POST", `/api/shared-sets/${result?.set?.sharedId}/add`)));
  expect(await status(b.as("GET", `/api/quizzes/${added.id}`))).toBe(200);

  const conversationId = crypto.randomUUID();
  const [asked, answered] = [crypto.randomUUID(), crypto.randomUUID()];
  await db.insert(conversation).values({ id: conversationId, userId: a.id, title: "Cells" });
  await db.insert(message).values({ id: asked, conversationId, role: "user", content: "What is a cell?" });
  await db.insert(message).values({ id: answered, conversationId, role: "assistant", content: "The smallest unit of life [1]." });
  expect(await share(b.as, "m_ana", { type: "answer", messageId: answered })).toBe(404);
  expect(await share(a.as, "m_ben", { type: "answer", messageId: asked })).toBe(404);
  expect(await share(a.as, "m_ben", { type: "answer", messageId: answered })).toBe(201);

  expect(await share(a.as, "m_ben", { type: "achievement", key: "first_quiz" })).toBe(400);
  await db.insert(unlockedAchievement).values({ userId: a.id, key: "first_quiz" });
  expect(await share(a.as, "m_ben", { type: "achievement", key: "first_quiz" })).toBe(201);
  expect((await messagesOf(b.as, "m_ana")).slice(1).map(({ extra }) => extra)).toEqual([
    { type: "answer", question: "What is a cell?", text: "The smallest unit of life." },
    { type: "achievement", key: "first_quiz" },
  ]);
  expect((await chatsOf(b.as))[0]?.last).toMatchObject({ extra: "achievement" });
});
