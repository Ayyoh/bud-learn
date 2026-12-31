import {
  addedSetSchema,
  attemptDetailSchema,
  createdSchema,
  type DirectMessage,
  directChatSchema,
  foundMessageListSchema,
  noteListSchema,
  PINS_MAX,
  quizDetailSchema,
} from "@budlearn/contracts";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it } from "vitest";
import { directMessage } from "../src/infra/db/schema.ts";
import { createTestApp } from "./harness.ts";
import { createSet, type Student } from "./study.ts";

const { db, close, signUpWithCookie, removeUsers } = createTestApp();
const emails = ["tools-ana@example.com", "tools-ben@example.com", "tools-cy@example.com"] as const;
beforeEach(() => removeUsers(...emails));
afterAll(close);

const json = async (response: Response | Promise<Response>) => (await response).json();
const status = async (response: Response | Promise<Response>) => (await response).status;
const openAt = async (as: Student, path: string) => directChatSchema.parse(await json(as("GET", `/api${path}`)));
const send = async (as: Student, path: string, text: string) => {
  const id = crypto.randomUUID();
  expect(await status(as("POST", `/api${path}`, { id, text }))).toBe(201);
  return id;
};
const edit = (as: Student, id: string, text: string) => status(as("PUT", `/api/sent-messages/${id}`, { text }));
const pin = (as: Student, id: string, pinned = true) => status(as("PUT", `/api/sent-messages/${id}/pin`, { pinned }));
const find = async (as: Student, path: string, words: string) =>
  foundMessageListSchema.parse(await json(as("GET", `/api${path}/search?q=${encodeURIComponent(words)}`)));
const last = async (as: Student, group: string) => (await openAt(as, `${group}/messages`)).messages.at(-1) as DirectMessage;

/** Ana is friends with Ben and Cy, and in a group with Ben. */
async function start() {
  const [a, b, c] = (await Promise.all(emails.map((email) => signUpWithCookie(email)))).map(({ as }) => as) as [Student, Student, Student];
  for (const [as, username] of [[a, "t_ana"], [b, "t_ben"], [c, "t_cy"]] as const) await as("PUT", "/api/username", { username });
  for (const [as, username] of [[b, "t_ben"], [c, "t_cy"]] as const) {
    await a("PUT", `/api/friends/${username}`);
    await as("PUT", "/api/friends/t_ana");
  }
  const { id } = createdSchema.parse(await json(a("POST", "/api/groups", { name: "Biology", usernames: ["t_ben"] })));
  return { a, b, c, group: `/groups/${id}`, chat: `/groups/${id}/messages` };
}

it("lets only the writer change a message, and only for a while", async () => {
  const { a, b, c, group, chat } = await start();
  const id = await send(a, chat, "The exam is on Mnday");
  expect(await last(a, group)).toMatchObject({ canEdit: true, edited: false });
  expect((await last(b, group)).canEdit).toBe(false);
  expect(await edit(b, id, "Mine now")).toBe(409);
  expect(await edit(c, id, "Mine now")).toBe(404);
  expect(await edit(a, id, "  ")).toBe(400);
  expect(await edit(a, id, "The exam is on Monday")).toBe(200);
  expect(await last(b, group)).toMatchObject({ text: "The exam is on Monday", edited: true });

  await db.update(directMessage).set({ createdAt: new Date(Date.now() - 16 * 60_000) }).where(eq(directMessage.id, id));
  expect((await last(a, group)).canEdit).toBe(false);
  expect(await edit(a, id, "On Friday")).toBe(409);

  // Not after a friendship ends, and not what was taken back.
  const direct = await send(a, "/messages/t_cy", "Hi");
  await c("DELETE", "/api/friends/t_ana");
  expect(await edit(a, direct, "Hey")).toBe(409);
  const gone = await send(a, chat, "Oops");
  await a("DELETE", `/api/sent-messages/${gone}`);
  expect(await edit(a, gone, "Back")).toBe(404);
});

it("pins messages for everyone who could see them, up to a number", async () => {
  const { a, b, c, group, chat } = await start();
  const pinnedOf = async (as: Student, path = chat) => (await openAt(as, path)).pinned.map(({ text }) => text);
  const ids = [];
  for (let index = 0; index <= PINS_MAX; index++) ids.push(await send(a, chat, `Note ${index}`));
  expect(await pin(c, ids[0] as string)).toBe(404);
  for (const id of ids) expect(await pin(b, id)).toBe(200);
  // The first one had to go.
  expect(await pinnedOf(a)).toEqual(["Note 5", "Note 4", "Note 3", "Note 2", "Note 1"]);
  expect((await openAt(a, chat)).messages.map(({ pinned }) => pinned)).toEqual([false, true, true, true, true, true]);
  expect(await pin(a, ids[5] as string, false)).toBe(200);
  await a("DELETE", `/api/sent-messages/${ids[4]}`);
  expect(await pinnedOf(b)).toEqual(["Note 3", "Note 2", "Note 1"]);

  await a("POST", `/api${group}/members`, { usernames: ["t_cy"] });
  expect(await pinnedOf(c)).toEqual([]);
  const direct = await send(c, "/messages/t_ana", "Just us");
  expect(await pin(a, direct)).toBe(200);
  expect(await pinnedOf(c, "/messages/t_ana")).toEqual(["Just us"]);
  expect(await pinnedOf(b)).toHaveLength(3);
});

it("finds messages, and opens the chat around one", async () => {
  const { a, b, c, group, chat } = await start();
  const first = await send(a, chat, `${"Some words before it. ".repeat(20)}Osmosis is 100% passive`);
  const [me] = await db.select().from(directMessage).where(eq(directMessage.id, first));
  await db.insert(directMessage).values(
    Array.from({ length: 100 }, (_unused, index) => ({ id: crypto.randomUUID(), userId: me?.userId as string, groupId: me?.groupId as string, text: `Message ${index}`, createdAt: new Date(Date.now() - 3_600_000) })),
  );
  await send(b, chat, "osmosis again");
  await send(a, "/messages/t_ben", "Osmosis for you alone");
  const found = await find(b, group, "OSMOSIS");
  expect(found.map(({ mine, from }) => [mine, from])).toEqual([[true, "Test"], [false, "Test"]]);
  expect(found[1]?.text).toMatch(/^….*Osmosis is 100% passive$/);
  // These mean nothing special.
  expect(await find(b, group, "0%")).toHaveLength(1);
  expect(await find(b, group, "o_m")).toEqual([]);
  expect(await status(b("GET", `/api${group}/search?q=o`))).toBe(400);
  expect(await status(c("GET", `/api${group}/search?q=osmosis`))).toBe(404);
  expect(await find(b, "/messages/t_ana", "osmosis")).toHaveLength(1);
  await a("POST", `/api${group}/members`, { usernames: ["t_cy"] });
  expect(await find(c, group, "osmosis")).toEqual([]);

  const middle = (await find(a, group, "Message 50"))[0]?.position as number;
  const around = await openAt(a, `${chat}?around=${middle}`);
  const numbers = (from: number, count: number) => Array.from({ length: count }, (_unused, index) => `Message ${from + index}`);
  expect(around.messages.map(({ text }) => text)).toEqual(numbers(31, 40));
  const after = await openAt(a, `${chat}?after=${around.later}`);
  expect(after.messages.map(({ text }) => text)).toEqual([...numbers(71, 29), "osmosis again"]);
  expect(after.later).toBeNull();
  expect((await openAt(a, `${chat}?before=${after.earlier}`)).messages.map(({ text }) => text)).toEqual(numbers(31, 40));
  expect((await openAt(a, chat)).later).toBeNull();
  const oldest = await openAt(a, `${chat}?around=${me?.position}`);
  expect(oldest).toMatchObject({ earlier: null, later: expect.any(Number) });
});

it("shows everyone's first result in a group quiz once they have their own", async () => {
  const { a, b, c, group } = await start();
  const question = { type: "true_false", prompt: "Cells live.", answer: "True", explanation: "" };
  const quizId = await createSet(a, "/api/quizzes/own", { title: "Cells", topicId: null, difficulty: "easy", questions: [question, { ...question, prompt: "Cells think.", answer: "False" }] });
  const share = (to: object) => status(a("POST", "/api/shares", { to, item: { type: "group_quiz", id: quizId } }));
  const take = async (as: Student, id: string, answers: string[]) => {
    const { questions } = quizDetailSchema.parse(await json(as("GET", `/api/quizzes/${id}`)));
    const response = await as("POST", `/api/quizzes/${id}/attempts`, {
      id: crypto.randomUUID(),
      timeZone: "UTC",
      answers: questions.map((one, index) => ({ questionId: one.id, response: answers[index] ?? "" })),
    });
    return attemptDetailSchema.parse(await response.json()).score;
  };
  // What they got before it began doesn't count.
  await take(a, quizId, ["True", "False"]);
  expect(await share({ username: "t_ben" })).toBe(400);
  expect(await share({ groupId: group.slice("/groups/".length) })).toBe(201);
  const quizOf = async (as: Student) => (await last(as, group)).groupQuiz;
  expect(await quizOf(a)).toEqual({ finished: 0, quizId, canStart: false, scores: null });
  expect(await last(b, group)).toMatchObject({ set: { title: "Cells", canAdd: false }, groupQuiz: { finished: 0, quizId: null, canStart: true } });

  const { id } = await last(b, group);
  const begin = (as: Student) => as("POST", `/api/sent-messages/${id}/add`);
  const first = addedSetSchema.parse(await json(begin(b)));
  expect(await status(begin(b))).toBe(409);
  expect(await status(begin(a))).toBe(404);
  // A copy that was deleted before finishing can be had again.
  await b("DELETE", `/api/quizzes/${first.id}`);
  expect((await quizOf(b))?.canStart).toBe(true);
  const copy = addedSetSchema.parse(await json(begin(b)));
  expect(await take(b, copy.id, ["True"])).toBe(50);
  await take(b, copy.id, ["True", "False"]);
  expect(await quizOf(a)).toMatchObject({ finished: 1, scores: null });
  expect((await quizOf(b))?.scores).toMatchObject([{ username: "t_ben", score: 50, isMe: true }]);
  await take(a, quizId, ["True", "False"]);
  expect((await quizOf(b))?.scores).toMatchObject([{ username: "t_ana", score: 100, isMe: false }, { username: "t_ben", score: 50 }]);

  // Results stay when the quizzes are gone, but nobody else can start.
  await b("DELETE", `/api/quizzes/${copy.id}`);
  await a("DELETE", `/api/quizzes/${quizId}`);
  expect(await quizOf(b)).toMatchObject({ canStart: false, quizId: null, finished: 2, scores: [{ score: 100 }, { score: 50 }] });
  expect(await status(c("POST", `/api/sent-messages/${id}/add`))).toBe(404);
});

it("plans a study session, and reminds those who come", async () => {
  const { a, b, c, group, chat } = await start();
  const startsAt = "2099-05-01T22:05:00.000Z";
  const soon = new Date(Date.now() + 3 * 24 * 3_600_000);
  soon.setUTCHours(22, 5, 0, 0);
  const plan = (as: Student, session: object = {}, id = crypto.randomUUID()) =>
    status(as("POST", `/api${group}/sessions`, { id, title: "Chapter 7", startsAt: soon.toISOString(), minutes: 60, timeZone: "UTC", ...session }));
  const remindersOf = async (as: Student) => noteListSchema.parse(await json(as("GET", "/api/reminders"))).map(({ date, time, text }) => ({ date, time, text }));
  expect(await plan(c)).toBe(404);
  expect(await plan(a, { startsAt })).toBe(400);
  expect(await plan(a, { startsAt: new Date(Date.now() - 1000).toISOString() })).toBe(400);
  const id = crypto.randomUUID();
  expect(await plan(a, {}, id)).toBe(201);
  expect(await plan(a, {}, id)).toBe(201);
  const day = soon.toISOString().slice(0, 10);
  expect(await remindersOf(a)).toEqual([{ date: day, time: "21:55", text: "Study session at 22:05: Chapter 7 (Biology)" }]);

  const come = (as: Student, coming: boolean) => status(as("PUT", `/api/sent-messages/${id}/coming`, { coming, timeZone: "Asia/Manila" }));
  expect(await come(c, true)).toBe(404);
  expect(await come(b, true)).toBe(200);
  expect(await come(b, true)).toBe(200);
  // Eight hours ahead, so it is the next day there.
  const nextDay = new Date(soon.getTime() + 24 * 3_600_000).toISOString().slice(0, 10);
  expect(await remindersOf(b)).toEqual([{ date: nextDay, time: "05:55", text: "Study session at 06:05: Chapter 7 (Biology)" }]);
  expect(await last(b, group)).toMatchObject({ canEdit: false, text: "", session: { title: "Chapter 7", minutes: 60, isComing: true, coming: [{ username: "t_ana" }, { username: "t_ben" }] } });
  expect((await openAt(b, chat)).pinned).toMatchObject([{ id, extra: "session", text: "Chapter 7", startsAt: soon.toISOString() }]);
  expect(await edit(a, id, "Chapter 8")).toBe(409);
  expect(await come(b, false)).toBe(200);
  expect(await remindersOf(b)).toEqual([]);
  expect((await last(a, group)).session?.coming).toHaveLength(1);

  // Leaving the group or calling it off takes the reminders along.
  await come(b, true);
  await b("DELETE", `/api${group}/members/t_ben`);
  expect(await remindersOf(b)).toEqual([]);
  await a("DELETE", `/api/sent-messages/${id}`);
  expect(await remindersOf(a)).toEqual([]);
  expect((await openAt(a, chat)).pinned).toEqual([]);

  const other = crypto.randomUUID();
  await plan(a, {}, other);
  await db.update(directMessage).set({ sessionStart: new Date(Date.now() - 2 * 3_600_000) }).where(eq(directMessage.id, other));
  expect(await status(a("PUT", `/api/sent-messages/${other}/coming`, { coming: false, timeZone: "UTC" }))).toBe(409);
  expect((await openAt(a, chat)).pinned).toEqual([]);
});
