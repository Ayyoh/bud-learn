import { addDays, addedSetSchema, COINS, createdSchema, directChatListSchema, directChatSchema, directMessageListSchema, groupGoalSchema, groupSchema, mondayOf, notificationListSchema, TYPING, weeklyRankingSchema } from "@budlearn/contracts";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it } from "vitest";
import sharp from "sharp";
import { studyDay, studyGroup, tutorUsage, user, wallet } from "../src/infra/db/schema.ts";
import { createTestApp, origin } from "./harness.ts";
import { createSet, type Student } from "./study.ts";

const { app, db, dependencies, close, files, groupScript, signUpWithCookie, removeUsers, tutorModel, visionScript } = createTestApp({ dailyLimit: 3 });
const emails = ["groups-ana@example.com", "groups-ben@example.com", "groups-cy@example.com", "groups-dee@example.com"] as const;
beforeEach(async () => {
  await removeUsers(...emails);
  tutorModel.doGenerateCalls.length = 0;
  groupScript.reply = () => "Hello all!";
});
afterAll(close);

const json = async (response: Response | Promise<Response>) => (await response).json();
const status = async (response: Response | Promise<Response>) => (await response).status;
const chatsOf = async (as: Student) => directChatListSchema.parse(await json(as("GET", "/api/messages")));
const read = async (as: Student, id: string) => directChatSchema.parse(await json(as("GET", `/api/groups/${id}/messages`)));
const textsOf = async (as: Student, id: string) => (await read(as, id)).messages.map(({ text }) => text);
const open = async (as: Student, id: string) => groupSchema.parse(await json(as("GET", `/api/groups/${id}`)));
const write = (as: Student, id: string, text: string, messageId = crypto.randomUUID()) =>
  status(as("POST", `/api/groups/${id}/messages`, { id: messageId, text }));

/** Ana is friends with Ben and Cy, and Ben with Dee. Ana makes a group with Ben and Cy. */
async function start() {
  const names = ["g_ana", "g_ben", "g_cy", "g_dee"];
  const students = [];
  for (const [index, email] of emails.entries()) {
    const { as, cookie } = await signUpWithCookie(email);
    await as("PUT", "/api/username", { username: names[index] });
    const [row] = await db.select().from(user).where(eq(user.email, email));
    students.push({ as, cookie, id: row?.id as string });
  }
  const [a, b, c, d] = students as [(typeof students)[0], (typeof students)[0], (typeof students)[0], (typeof students)[0]];
  for (const [one, other, oneName, otherName] of [[a, b, "g_ana", "g_ben"], [a, c, "g_ana", "g_cy"], [b, d, "g_ben", "g_dee"]] as const) {
    await one.as("PUT", `/api/friends/${otherName}`);
    await other.as("PUT", `/api/friends/${oneName}`);
  }
  const response = await a.as("POST", "/api/groups", { name: " Biology ", usernames: ["g_ben", "g_cy"] });
  expect(response.status).toBe(201);
  return { a, b, c, d, id: createdSchema.parse(await response.json()).id };
}

it("is made of friends, who can add their own", async () => {
  const { a, b, c, d, id } = await start();
  expect(await status(a.as("POST", "/api/groups", { name: "X", usernames: ["g_dee"] }))).toBe(409);
  expect(await status(a.as("POST", "/api/groups", { name: "X", usernames: [] }))).toBe(400);
  expect(notificationListSchema.parse(await json(b.as("GET", "/api/notifications")))).toContainEqual(
    expect.objectContaining({ kind: "group_added", detail: "Biology" }),
  );
  expect(await open(b.as, id)).toMatchObject({ name: "Biology", isOwner: false, members: [{ username: "g_ana", isOwner: true }, { isMe: true }, { username: "g_cy" }] });

  await write(a.as, id, "Before Dee");
  for (const path of ["", "/messages", "/sets"]) expect(await status(d.as("GET", `/api/groups/${id}${path}`))).toBe(404);
  expect(await status(d.as("GET", `/api/groups/${id}/ranking?timeZone=UTC`))).toBe(404);
  expect(await write(d.as, id, "Hi")).toBe(404);
  expect(await status(a.as("POST", `/api/groups/${id}/members`, { usernames: ["g_dee"] }))).toBe(409);
  expect(await status(b.as("POST", `/api/groups/${id}/members`, { usernames: ["g_dee"] }))).toBe(201);
  // Whoever joins sees what is written from then on.
  expect(await textsOf(d.as, id)).toEqual([]);
  await write(d.as, id, "Hello all");
  expect(await textsOf(d.as, id)).toEqual(["Hello all"]);
  expect(await textsOf(c.as, id)).toEqual(["Before Dee", "Hello all"]);

  expect(await status(b.as("PUT", `/api/groups/${id}`, { name: "Mine" }))).toBe(409);
  expect(await status(b.as("DELETE", `/api/groups/${id}/members/g_cy`))).toBe(409);
  expect(await status(a.as("PUT", `/api/groups/${id}`, { name: "Bio" }))).toBe(200);
  expect(await status(a.as("DELETE", `/api/groups/${id}/members/g_cy`))).toBe(200);
  expect(await status(c.as("GET", `/api/groups/${id}`))).toBe(404);
  // Whoever has been in it longest takes over, and the last to leave takes the group along.
  await a.as("DELETE", `/api/groups/${id}/members/g_ana`);
  expect(await open(b.as, id)).toMatchObject({ name: "Bio", isOwner: true });
  await b.as("DELETE", `/api/groups/${id}/members/g_ben`);
  await d.as("DELETE", `/api/groups/${id}/members/g_dee`);
  expect(await db.select().from(studyGroup).where(eq(studyGroup.id, id))).toEqual([]);
});

it("counts what each member hasn't read, and hides people with a block between them from each other", async () => {
  const { a, b, c, id } = await start();
  expect((await chatsOf(b.as))[0]).toMatchObject({ person: null, group: { id, name: "Biology" }, unread: 0, last: null });
  const first = crypto.randomUUID();
  await write(a.as, id, "One", first);
  await write(c.as, id, "Two");
  const groupOf = async (as: Student) => (await chatsOf(as)).find(({ group }) => group?.id === id);
  expect(await groupOf(b.as)).toMatchObject({ unread: 2, last: { text: "Two", mine: false } });
  expect((await groupOf(a.as))?.unread).toBe(1);
  await b.as("POST", `/api/groups/${id}/read`);
  expect((await groupOf(b.as))?.unread).toBe(0);
  expect((await read(a.as, id)).messages[0]).toMatchObject({ mine: true, seenBy: 1 });
  await c.as("PUT", `/api/sent-messages/${first}/reaction`, { face: "love" });
  expect((await read(b.as, id)).messages[0]?.reactions).toEqual([{ face: "love", count: 1, mine: false }]);

  await b.as("PUT", "/api/blocks/g_cy");
  expect(await textsOf(b.as, id)).toEqual(["One"]);
  expect((await read(b.as, id)).messages[0]?.reactions).toEqual([]);
  expect((await open(c.as, id)).members.map(({ username }) => username)).toEqual(["g_ana", "g_cy"]);
  await b.as("DELETE", "/api/blocks/g_cy");
  await a.as("DELETE", `/api/sent-messages/${first}`);
  expect((await read(b.as, id)).messages[0]).toMatchObject({ deleted: true, text: "" });
});

it("shares decks that every member can take once, and ranks them", async () => {
  const { a, b, c, id } = await start();
  const deck = await createSet(a.as, "/api/decks/own", { title: "Cells", topicId: null, cards: [{ front: "a", back: "b", difficulty: "easy" }] });
  const share = () => a.as("POST", "/api/shares", { to: { groupId: id }, item: { type: "deck", id: deck } });
  await share();
  await share();
  const sets = async (as: Student) => directMessageListSchema.parse(await json(as("GET", `/api/groups/${id}/sets`)));
  const [sent, ...rest] = await sets(b.as);
  expect(rest).toEqual([]);
  expect(sent?.set).toMatchObject({ title: "Cells", canAdd: true, added: false, sharedId: null });
  const take = (as: Student) => as("POST", `/api/sent-messages/${sent?.id}/add`);
  const copy = addedSetSchema.parse(await json(take(b.as)));
  expect(await status(b.as("GET", `/api/decks/${copy.id}`))).toBe(200);
  expect(await status(take(b.as))).toBe(409);
  expect(await status(take(a.as))).toBe(404);
  expect(await status(take(c.as))).toBe(201);
  expect((await sets(b.as))[0]?.set).toMatchObject({ added: true, canAdd: false });
  expect((await sets(a.as))[0]?.set).toMatchObject({ added: true, addedBy: 2 });

  const today = new Date().toISOString().slice(0, 10);
  await db.insert(studyDay).values([{ userId: b.id, date: today, xp: 40 }, { userId: c.id, date: today, xp: 90 }]);
  const ranking = async (as: Student) => weeklyRankingSchema.parse(await json(as("GET", `/api/groups/${id}/ranking?timeZone=UTC`))).map(({ username, xp }) => [username, xp]);
  expect(await ranking(a.as)).toEqual([["g_cy", 90], ["g_ben", 40], ["g_ana", 0]]);
});

it("tells everyone in the group about messages, and who is typing only to those who show it", async () => {
  const { a, b, c, id } = await start();
  await c.as("PUT", "/api/username/seen", { showSeen: false });
  const heard: Record<"b" | "c", string[]> = { b: [], c: [] };
  const listen = (name: "b" | "c", userId: string) =>
    dependencies.changes.subscribe(userId, { onChange: (topic) => heard[name].push(topic), onTyping: (typing) => heard[name].push(`${TYPING} ${typing}`), onEnd: () => {} });
  const stop = [await listen("b", b.id), await listen("c", c.id)];
  await a.as("POST", `/api/groups/${id}/typing`);
  await write(a.as, id, "Hi");
  await expect.poll(() => heard.c.includes("messages") && heard.b.includes("messages")).toBe(true);
  expect(heard.b[0]).toBe(`typing ${JSON.stringify({ username: "g_ana", name: "Test", groupId: id })}`);
  expect(heard.c.join()).not.toContain(TYPING);
  await a.as("PUT", `/api/groups/${id}`, { name: "Bio" });
  await expect.poll(() => heard.b.includes("groups")).toBe(true);
  for (const end of stop) end();
});

const bySayingOf = async (as: Student, id: string) => (await read(as, id)).messages.map(({ bud, mine, text }) => ({ bud, mine, text }));

it("lets Bud answer for everyone, from what they all could see", async () => {
  const { a, b, c, d, id } = await start();
  await write(a.as, id, "A secret from before Dee");
  await b.as("POST", `/api/groups/${id}/members`, { usernames: ["g_dee"] });
  await write(c.as, id, "I think it is osmosis");
  let answer: (text: string) => void = () => {};
  groupScript.reply = () => new Promise<string>((resolve) => (answer = resolve));
  const question = crypto.randomUUID();
  await write(a.as, id, "@bud is that right?", question);
  // Trying again after a lost connection asks only once, and an address asks nothing.
  await write(a.as, id, "@bud is that right?", question);
  await write(b.as, id, "Write to me@bud.example or @buddy");
  await expect.poll(() => tutorModel.doGenerateCalls.length).toBe(1);
  expect(await bySayingOf(b.as, id)).toContainEqual({ bud: "thinking", mine: false, text: "" });
  const prompt = JSON.stringify(tutorModel.doGenerateCalls[0]?.prompt);
  expect(prompt).toContain("Another student: I think it is osmosis");
  expect(prompt).toContain("Asking: @bud is that right?");
  expect(prompt).not.toContain("secret");
  expect(prompt).not.toMatch(/g_ana|g_cy/);
  answer("Yes, it is $$x$$.");
  await expect.poll(() => bySayingOf(d.as, id)).toContainEqual({ bud: "done", mine: false, text: "Yes, it is $$x$$." });

  const answered = (await read(a.as, id)).messages.find(({ bud }) => bud);
  expect(answered).toMatchObject({ canDelete: true, replyTo: { id: question, mine: true, text: "@bud is that right?" } });
  expect((await read(b.as, id)).messages.find(({ bud }) => bud)?.canDelete).toBe(false);
  expect(await status(b.as("POST", "/api/reports", { username: "g_ana", messageId: answered?.id, reason: "spam", note: "" }))).toBe(404);
  expect(await db.select().from(tutorUsage).where(eq(tutorUsage.userId, a.id))).toHaveLength(1);

  // A failure is said and not charged, and the day's limit counts here too.
  groupScript.reply = () => Promise.reject(new Error("Down"));
  await write(a.as, id, "@Bud and now?");
  await expect.poll(() => bySayingOf(b.as, id)).toContainEqual({ bud: "failed", mine: false, text: "Bud couldn't answer. Ask again." });
  expect(await db.select().from(tutorUsage).where(eq(tutorUsage.userId, a.id))).toHaveLength(1);
  await db.insert(tutorUsage).values([{ userId: a.id }, { userId: a.id }]);
  await write(a.as, id, "@Bud once more");
  await expect.poll(async () => (await bySayingOf(b.as, id)).at(-1)).toMatchObject({ bud: "failed", text: expect.stringContaining("used up") });
  expect(await status(a.as("DELETE", `/api/sent-messages/${answered?.id}`))).toBe(200);
});

it("passes a picture on without where it was taken, and lets Bud read it", async () => {
  const { a, b, c, d, id } = await start();
  const photo = await sharp({ create: { width: 3000, height: 1000, channels: 3, background: "#ff0000" } }).jpeg().withExif({ IFD3: { GPSLatitudeRef: "N" } }).toBuffer();
  const send = async (content: Buffer<ArrayBuffer> | string, message: object) => {
    const body = new FormData();
    body.append("file", new File([content], "notes.jpg"));
    body.append("message", JSON.stringify(message));
    return status(app.request(`${origin}/api/groups/${id}/pictures`, { method: "POST", body, headers: { Cookie: a.cookie, Origin: origin } }));
  };
  const messageId = crypto.randomUUID();
  expect(await send("nonsense", { id: messageId, text: "" })).toBe(400);
  expect(await send(photo, { id: "x", text: "" })).toBe(400);
  expect(await send(photo, { id: messageId, text: "" })).toBe(201);
  expect(await send(photo, { id: messageId, text: "" })).toBe(201);
  const kept = () => [...files.keys()].filter((key) => key.startsWith(`messages/${a.id}/`));
  expect(kept()).toHaveLength(1);
  expect((await read(b.as, id)).messages).toMatchObject([{ text: "", picture: { width: 1600, height: 533 } }]);
  const open = (as: Student) => as("GET", `/api/sent-messages/${messageId}/picture`);
  const { format, exif } = await sharp(await (await open(b.as)).arrayBuffer()).metadata();
  expect([format, exif]).toEqual(["webp", undefined]);
  expect(await status(open(d.as))).toBe(404);
  await c.as("PUT", "/api/blocks/g_ana");
  expect(await status(open(c.as))).toBe(404);

  visionScript.text = "2x + 3 = 7";
  const answer = { id: crypto.randomUUID(), text: "@Bud how do I solve this?", replyTo: messageId };
  await b.as("POST", `/api/groups/${id}/messages`, answer);
  await expect.poll(() => tutorModel.doGenerateCalls.length).toBe(1);
  expect(JSON.stringify(tutorModel.doGenerateCalls[0]?.prompt)).toContain("2x + 3 = 7");
  await expect.poll(async () => (await bySayingOf(b.as, id)).at(-1)?.bud).toBe("done");

  await a.as("DELETE", `/api/sent-messages/${messageId}`);
  expect(kept()).toEqual([]);
  expect((await read(b.as, id)).messages[1]?.replyTo).toMatchObject({ deleted: true, picture: false });
  expect(await status(open(b.as))).toBe(404);
  // With the group go its pictures.
  expect(await send(photo, { id: crypto.randomUUID(), text: "Another" })).toBe(201);
  expect(kept()).toHaveLength(1);
  for (const [as, name] of [[b.as, "g_ben"], [c.as, "g_cy"], [a.as, "g_ana"]] as const) await as("DELETE", `/api/groups/${id}/members/${name}`);
  expect(kept()).toEqual([]);
});

it("quotes only what a member may see, and stays quiet when muted", async () => {
  const { a, b, d, id } = await start();
  const early = crypto.randomUUID();
  await write(a.as, id, "Before Dee", early);
  await b.as("POST", `/api/groups/${id}/members`, { usernames: ["g_dee"] });
  const reply = (as: Student, text: string, replyTo: string) => status(as("POST", `/api/groups/${id}/messages`, { id: crypto.randomUUID(), text, replyTo }));
  expect(await reply(b.as, "Right", early)).toBe(201);
  expect((await read(a.as, id)).messages.at(-1)?.replyTo).toMatchObject({ id: early, mine: true, text: "Before Dee" });
  expect((await read(d.as, id)).messages.at(-1)).toMatchObject({ text: "Right", replyTo: null });
  // Something from another chat is never quoted.
  const elsewhere = crypto.randomUUID();
  await a.as("POST", "/api/messages/g_ben", { id: elsewhere, text: "Just for you" });
  expect(await reply(a.as, "Look", elsewhere)).toBe(201);
  expect((await read(b.as, id)).messages.at(-1)?.replyTo).toBeNull();

  expect(await status(b.as("PUT", `/api/groups/${id}/mute`, { muted: true }))).toBe(200);
  expect(await status(b.as("PUT", "/api/messages/g_ana/mute", { muted: true }))).toBe(200);
  expect((await chatsOf(b.as)).map(({ muted, unread }) => [muted, unread > 0])).toEqual([[true, true], [true, true]]);
  expect((await read(b.as, id)).muted).toBe(true);
  expect((await chatsOf(a.as)).some(({ muted }) => muted)).toBe(false);
  await b.as("PUT", "/api/messages/g_ana/mute", { muted: false });
  expect((await chatsOf(b.as)).filter(({ muted }) => muted)).toHaveLength(1);
});

it("pays everyone who helped reach the week's goal once, whatever the number of groups", async () => {
  const { a, b, c, id } = await start();
  const goalOf = async (as: Student, group = id) => groupGoalSchema.parse(await json(as("GET", `/api/groups/${group}/goal?timeZone=UTC`)));
  const set = (as: Student, target: number | null, group = id) => status(as("PUT", `/api/groups/${group}/goal`, { target, timeZone: "UTC" }));
  const monday = mondayOf(new Date().toISOString().slice(0, 10));
  const collect = (as: Student, week = monday, group = id) => status(as("POST", `/api/groups/${group}/goal/collect`, { week, timeZone: "UTC" }));
  const coins = async (userId: string) => (await db.select().from(wallet).where(eq(wallet.userId, userId)))[0]?.coins ?? 0;
  expect(await goalOf(a.as)).toEqual({ thisWeek: null, lastWeek: null });
  expect(await set(b.as, 500)).toBe(409);
  expect(await set(a.as, 3)).toBe(400);
  expect(await set(a.as, 500)).toBe(200);
  await db.insert(studyDay).values([{ userId: a.id, date: monday, xp: 300 }, { userId: b.id, date: monday, xp: 190 }, { userId: c.id, date: monday, xp: 10 }]);
  expect(await goalOf(b.as)).toMatchObject({ thisWeek: { week: monday, target: 500, xp: 500, mine: 190, canCollect: true, collected: false } });
  expect((await goalOf(c.as)).thisWeek?.canCollect).toBe(false);
  expect(await collect(c.as)).toBe(409);
  expect((await Promise.all([collect(b.as), collect(b.as)])).filter((code) => code === 200).length).toBeGreaterThan(0);
  expect(await coins(b.id)).toBe(COINS.groupGoal);
  expect((await goalOf(b.as)).thisWeek).toMatchObject({ canCollect: false, collected: true });

  const other = createdSchema.parse(await json(b.as("POST", "/api/groups", { name: "Second", usernames: ["g_ana"] }))).id;
  // Whoever hides their XP from everyone isn't counted, so nobody can work it out.
  await set(b.as, 500, other);
  expect(await collect(b.as, monday, other)).toBe(409);
  await db.insert(studyDay).values({ userId: b.id, date: addDays(monday, 1), xp: 250 });
  expect((await goalOf(a.as, other)).thisWeek).toMatchObject({ xp: 740 });
  const privacy = await (await b.as("GET", "/api/profile-privacy")).json() as object;
  await b.as("PUT", "/api/profile-privacy", { ...privacy, level: "me" });
  expect((await goalOf(a.as, other)).thisWeek).toMatchObject({ xp: 300, mine: 300 });
  expect((await goalOf(b.as, other)).thisWeek?.mine).toBeNull();
  // Last week had no goal, and can't get one afterwards.
  expect(await collect(a.as, addDays(monday, -7))).toBe(409);
  expect(await set(a.as, null)).toBe(200);
  expect((await goalOf(a.as)).thisWeek).toBeNull();
});
