import {
  addDays,
  addedSetSchema,
  ASK_AGAIN_DAYS,
  battleSchema,
  battleSearchSchema,
  challengeListSchema,
  deckDetailSchema,
  DEFAULT_PRIVACY,
  friendsSchema,
  MAX_FRIENDS,
  mondayOf,
  notificationListSchema,
  PEOPLE_SHOWN,
  personListSchema,
  quizDetailSchema,
  sharedSetListSchema,
  subjectListSchema,
  suggestionListSchema,
  usernameSchema,
  visitSchema,
  weeklyRankingSchema,
} from "@budlearn/contracts";
import { eq, like } from "drizzle-orm";
import { afterAll, beforeEach, expect, it } from "vitest";
import { battle, battlePlayer, battleQueue, declinedRequest, notification, picture, friendship, quizQuestion, studentLook, streakFreeze, studyDay, user, username as usernames, wallet } from "../src/infra/db/schema.ts";
import { makeUsername } from "../src/modules/people/make-username.ts";
import { createTestApp } from "./harness.ts";
import { createSet, type Student } from "./study.ts";

const { db, close, signUp, removeUsers } = createTestApp();
const [ana, ben, cy] = ["friends-ana@example.com", "friends-ben@example.com", "friends-cy@example.com"] as const;
const crowd = "friends-crowd-%";
beforeEach(async () => {
  await removeUsers(ana, ben, cy);
  await db.delete(user).where(like(user.email, crowd));
});
afterAll(close);

const timeZone = "Asia/Manila";
const json = async (response: Response | Promise<Response>) => (await response).json();
const status = async (response: Response | Promise<Response>) => (await response).status;
const friendsOf = async (as: Student) => friendsSchema.parse(await json(as("GET", "/api/friends")));
const newsOf = async (as: Student) => notificationListSchema.parse(await json(as("GET", "/api/notifications")));
const visit = async (as: Student, username: string) =>
  visitSchema.parse(await json(as("GET", `/api/people/${username}?timeZone=${timeZone}`)));
const names = (people: { username: string }[]) => people.map(({ username }) => username);

async function join(email: string, username: string) {
  const as = await signUp(email);
  expect(await status(as("PUT", "/api/username", { username }))).toBe(200);
  const [row] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
  if (!row) throw new Error("No such student");
  return { as, id: row.id };
}
async function joinFriends() {
  const [a, b] = [await join(ana, "f_ana"), await join(ben, "f_ben")];
  await a.as("PUT", "/api/friends/f_ben");
  await b.as("PUT", "/api/friends/f_ana");
  return [a, b] as const;
}

it("gives every username to one student only", async () => {
  expect(usernameSchema.parse(" @Ana_1 ")).toBe("ana_1");
  for (const wrong of ["ab", "1abc", "has space", "a".repeat(21), "émile"]) expect(usernameSchema.safeParse(wrong).success).toBe(false);
  const { as } = await join(ana, "F_Ana");
  expect((await friendsOf(as)).username).toBe("f_ana");
  const other = await signUp(ben);
  expect(await status(other("PUT", "/api/username", { username: "f_ana" }))).toBe(409);
  // Both at once can't get the same one.
  const both = await Promise.all([as, other].map((student) => status(student("PUT", "/api/username", { username: "f_new" }))));
  expect(both.sort()).toEqual([200, 409]);
  // Keeping one's own is fine.
  const owner = (await friendsOf(as)).username === "f_new" ? as : other;
  expect(await status(owner("PUT", "/api/username", { username: "f_new" }))).toBe(200);
});

it("gives every new account a username made from its name", async () => {
  // Everyone in these tests is called Test, so most get a number.
  const students = await Promise.all([ana, ben].map((email) => signUp(email)));
  const given = await Promise.all(students.map(async (as) => (await friendsOf(as)).username));
  for (const name of given) expect(name).toMatch(/^test(_\d{6})?$/);
  expect(new Set(given).size).toBe(2);
  // They can be found before they have opened anything.
  const [row] = await db.select().from(usernames).innerJoin(user, eq(user.id, usernames.userId)).where(eq(user.email, ben));
  expect(row?.username).toMatchObject({ username: given[1], listed: true });

  expect(["Ana Réyes", "  7up Fan ", "bld 2", "Maximiliana Constantina"].map((name) => makeUsername(name))).toEqual([
    "ana_reyes",
    "up_fan",
    "bld_2",
    "maximiliana_constant",
  ]);
  expect(makeUsername("李雷")).toMatch(/^student_\d{6}$/);
  expect(makeUsername("Jo")).toMatch(/^jo_\d{6}$/);
  expect(usernameSchema.safeParse(makeUsername("Maximiliana Constantina", true)).success).toBe(true);
});

it("asks, accepts, declines and ends a friendship", async () => {
  const [a, b] = [await join(ana, "f_ana"), await join(ben, "f_ben")];
  expect(await status(a.as("PUT", "/api/friends/f_nobody"))).toBe(404);
  expect(await status(a.as("PUT", "/api/friends/f_ana"))).toBe(400);
  expect(await status(a.as("PUT", "/api/friends/F_BEN"))).toBe(200);
  expect(await status(a.as("PUT", "/api/friends/f_ben"))).toBe(200);
  expect(names((await friendsOf(a.as)).sent)).toEqual(["f_ben"]);
  expect(names((await friendsOf(b.as)).received)).toEqual(["f_ana"]);
  expect((await newsOf(b.as))).toMatchObject([{ kind: "friend_request", person: { username: "f_ana" }, read: false }]);
  await b.as("POST", "/api/notifications/read");
  expect((await newsOf(b.as))[0]?.read).toBe(true);

  // Declining is quiet.
  await b.as("DELETE", "/api/friends/f_ana");
  expect(await friendsOf(a.as)).toMatchObject({ sent: [], friends: [] });
  expect(await newsOf(a.as)).toEqual([]);
  expect(await newsOf(b.as)).toEqual([]);

  // Whoever was declined has to wait before asking again, but not the other one.
  const canAsk = async () => (await visit(a.as, "f_ben")).canAsk;
  expect(await canAsk()).toBe(false);
  expect(await status(a.as("PUT", "/api/friends/f_ben"))).toBe(409);
  expect((await visit(b.as, "f_ana")).canAsk).toBe(true);
  await db.update(declinedRequest).set({ declinedAt: new Date(Date.now() - (ASK_AGAIN_DAYS * 24 + 1) * 3_600_000) }).where(eq(declinedRequest.userId, a.id));
  expect(await canAsk()).toBe(true);
  // Taking a request back isn't declining it.
  await a.as("PUT", "/api/friends/f_ben");
  await a.as("DELETE", "/api/friends/f_ben");
  expect(await canAsk()).toBe(true);

  // Both ask at the same moment, which makes them friends.
  await Promise.all([a.as("PUT", "/api/friends/f_ben"), b.as("PUT", "/api/friends/f_ana")]);
  for (const [{ as }, other] of [[a, "f_ben"], [b, "f_ana"]] as const) {
    expect(await friendsOf(as)).toMatchObject({ friends: [{ username: other, name: "Test" }], sent: [], received: [] });
  }
  expect([...(await newsOf(a.as)), ...(await newsOf(b.as))].map(({ kind }) => kind)).toEqual(["friend_accepted"]);
  await a.as("DELETE", "/api/friends/f_ben");
  expect((await friendsOf(b.as)).friends).toEqual([]);
});

it("limits how many friends and requests someone can have", async () => {
  const a = await join(ana, "f_ana");
  await join(ben, "f_ben");
  const others = Array.from({ length: MAX_FRIENDS }, (_, index) => ({ id: crypto.randomUUID(), name: "Crowd", email: crowd.replace("%", `${index}`) }));
  await db.insert(user).values(others);
  await db.insert(friendship).values(others.map(({ id }) => ({ userId: a.id, friendId: id })));
  expect(await status(a.as("PUT", "/api/friends/f_ben"))).toBe(409);
});

it("shows a profile as far as its owner allows, and nothing to someone who is blocked", async () => {
  const [a, b] = [await join(ana, "f_ana"), await join(ben, "f_ben")];
  await db.insert(wallet).values({ userId: a.id, coins: 40 });
  const stranger = await visit(b.as, "f_ana");
  expect(stranger.relation).toBe("none");
  expect(stranger.card).toMatchObject({ username: "f_ana", level: { xp: 0 }, streak: null, results: null, coins: null });
  await a.as("PUT", "/api/friends/f_ben");
  expect((await visit(b.as, "f_ana")).relation).toBe("received");
  expect((await visit(a.as, "f_ben")).relation).toBe("sent");
  await b.as("PUT", "/api/friends/f_ana");
  const friend = await visit(b.as, "F_Ana");
  expect(friend.relation).toBe("friends");
  expect(friend.card.streak).not.toBeNull();
  expect(friend.card.coins).toBeNull();
  await a.as("PUT", "/api/profile-privacy", { ...DEFAULT_PRIVACY, streak: "me" });
  expect((await visit(b.as, "f_ana")).card.streak).toBeNull();
  expect((await visit(a.as, "f_ana")).relation).toBe("self");

  await a.as("PUT", "/api/blocks/f_ben");
  expect(await status(b.as("GET", `/api/people/f_ana?timeZone=${timeZone}`))).toBe(404);
  expect(await status(b.as("PUT", "/api/friends/f_ana"))).toBe(404);
  expect((await friendsOf(b.as)).friends).toEqual([]);
  expect(await newsOf(a.as)).toEqual([]);
  expect((await visit(a.as, "f_ben")).relation).toBe("blocked");
  expect(names((await friendsOf(a.as)).blocked)).toEqual(["f_ben"]);
  expect(await status(a.as("PUT", "/api/friends/f_ben"))).toBe(409);
  await a.as("DELETE", "/api/blocks/f_ben");
  expect((await visit(b.as, "f_ana")).relation).toBe("none");
});

it("doesn't use up a streak freeze when a friend looks", async () => {
  const [a, b] = await joinFriends();
  const day = (ago: number) => new Date(Date.now() - ago * 24 * 60 * 60 * 1000).toLocaleDateString("en-CA", { timeZone });
  await db.insert(studyDay).values([3, 2].map((ago) => ({ userId: a.id, date: day(ago), xp: 20 })));
  await db.insert(streakFreeze).values({ id: crypto.randomUUID(), userId: a.id, boughtOn: day(3) });
  expect((await visit(b.as, "f_ana")).card.streak?.current).toBeGreaterThanOrEqual(2);
  expect((await db.select().from(streakFreeze).where(eq(streakFreeze.userId, a.id)))[0]?.usedOn).toBeNull();
});

const ownQuiz = {
  title: "Cells",
  topicId: null as string | null,
  difficulty: "easy",
  questions: [{ type: "true_false", prompt: "Cells are alive.", answer: "True", explanation: "They are." }],
};

it("shares a copy of a quiz or deck with a friend", async () => {
  const [a, b] = await joinFriends();
  const c = await join(cy, "f_cy");
  await a.as("POST", "/api/subjects", { name: "Biology" });
  const [subject] = subjectListSchema.parse(await json(a.as("GET", "/api/subjects")));
  await a.as("POST", `/api/subjects/${subject?.id}/topics`, { name: "The cell" });
  const topicId = subjectListSchema.parse(await json(a.as("GET", "/api/subjects")))[0]?.topics[0]?.id ?? null;
  const quizId = await createSet(a.as, "/api/quizzes/own", { ...ownQuiz, topicId });
  // Where a question came from may be private, so it must not travel along.
  await db.update(quizQuestion).set({ origin: { documentId: crypto.randomUUID(), documentName: "Diary.pdf", page: 1, excerpt: "Secret" } as never }).where(eq(quizQuestion.setId, quizId));

  const share = (as: Student, username: string, kind = "quiz", setId = quizId) => as("POST", "/api/shares", { to: { username }, item: { type: kind, id: setId } });
  expect(await status(share(a.as, "f_cy"))).toBe(409);
  expect(await status(share(b.as, "f_ana"))).toBe(404);
  expect(await status(share(a.as, "f_ben", "deck"))).toBe(404);
  expect(await status(share(a.as, "f_ben"))).toBe(201);
  expect(await status(share(a.as, "f_ben"))).toBe(201);
  const inbox = async () => sharedSetListSchema.parse(await json(b.as("GET", "/api/shared-sets")));
  const [shared, ...rest] = await inbox();
  expect(rest).toEqual([]);
  expect(shared).toMatchObject({ kind: "quiz", title: "Cells", size: 1, from: { username: "f_ana" } });
  expect((await newsOf(b.as))[0]).toMatchObject({ kind: "set_shared", detail: "Cells" });

  expect(await status(c.as("POST", `/api/shared-sets/${shared?.id}/add`))).toBe(404);
  const added = await Promise.all([1, 2].map(() => b.as("POST", `/api/shared-sets/${shared?.id}/add`)));
  expect(added.map((response) => response.status).sort()).toEqual([201, 404]);
  const copy = addedSetSchema.parse(await added.find(({ status }) => status === 201)?.json());
  expect(copy.id).not.toBe(quizId);
  expect(await inbox()).toEqual([]);
  const quiz = quizDetailSchema.parse(await json(b.as("GET", `/api/quizzes/${copy.id}`)));
  expect(quiz).toMatchObject({ title: "Cells", own: false, sharedBy: "Test", difficulty: "easy", topic: { name: "The cell", subjectName: "Biology" } });
  expect((await db.select().from(quizQuestion).where(eq(quizQuestion.setId, copy.id)))[0]).toMatchObject({ answer: "True", origin: null });
  // The copy stays when the original goes.
  await a.as("DELETE", `/api/quizzes/${quizId}`);
  expect(await status(b.as("GET", `/api/quizzes/${copy.id}`))).toBe(200);

  const deckId = await createSet(a.as, "/api/decks/own", { title: "Words", topicId: null, cards: [{ front: "Hola", back: "Hello", difficulty: "easy" }] });
  await share(a.as, "f_ben", "deck", deckId);
  const [deck] = await inbox();
  const deckCopy = addedSetSchema.parse(await json(b.as("POST", `/api/shared-sets/${deck?.id}/add`)));
  expect(deckDetailSchema.parse(await json(b.as("GET", `/api/decks/${deckCopy.id}`)))).toMatchObject({ sharedBy: "Test", topic: null, cards: [{ front: "Hola", reviewCount: 0 }] });

  // Nothing is left of what someone sent once they are no longer a friend.
  await share(a.as, "f_ben", "deck", deckId);
  const [again] = await inbox();
  await b.as("DELETE", "/api/friends/f_ana");
  expect(await inbox()).toEqual([]);
  expect(await status(b.as("POST", `/api/shared-sets/${again?.id}/add`))).toBe(404);
});

it("challenges a friend, who can say no or join, and nobody else can", async () => {
  const [a, b] = await joinFriends();
  const c = await join(cy, "f_cy");
  const search = async (as: Student, challenge: string) => as("POST", "/api/battles/search", { subject: "history", friend: true, challenge, timeZone });
  const challengesFor = async (as: Student) => challengeListSchema.parse(await json(as("GET", "/api/battles/challenges")));
  expect(await status(search(a.as, "f_cy"))).toBe(409);
  const { code } = battleSearchSchema.parse(await json(search(a.as, "f_ben")));
  expect(await challengesFor(b.as)).toMatchObject([{ code, subject: "history", from: { username: "f_ana" } }]);
  expect(await challengesFor(c.as)).toEqual([]);
  expect(await status(c.as("POST", "/api/battles/join", { code, timeZone }))).toBe(404);
  // Nobody else can turn it down either.
  await c.as("DELETE", `/api/battles/challenges/${code}`);
  expect(await json(search(a.as, "f_ben"))).toMatchObject({ code, declined: false });
  await b.as("DELETE", `/api/battles/challenges/${code}`);
  expect(await json(search(a.as, "f_ben"))).toMatchObject({ code, declined: true });
  expect(await challengesFor(b.as)).toEqual([]);

  // Leaving takes a challenge back, and a new one starts over.
  await a.as("DELETE", "/api/battles/search");
  const next = battleSearchSchema.parse(await json(search(a.as, "f_ben")));
  expect(next.declined).toBe(false);
  expect(await status(b.as("POST", "/api/battles/join", { code: next.code, timeZone }))).toBe(201);
  expect(await challengesFor(b.as)).toEqual([]);
  expect((battleSearchSchema.parse(await json(search(a.as, "f_ben")))).battleId).not.toBeNull();
});

it("tells a friend about a challenge they missed, once, until they play or part", async () => {
  const [a, b] = await joinFriends();
  const search = async (as: Student, challenge: string, subject = "history") =>
    battleSearchSchema.parse(await json(as("POST", "/api/battles/search", { subject, friend: true, challenge, timeZone })));
  const leave = (as: Student) => as("DELETE", "/api/battles/search");
  const missed = async (as: Student) => (await newsOf(as)).filter(({ kind }) => kind === "challenge_missed");

  // Not while it can still be answered, and not twice.
  await search(a.as, "f_ben");
  expect(await missed(b.as)).toEqual([]);
  await leave(a.as);
  expect(await missed(b.as)).toMatchObject([{ person: { username: "f_ana" }, detail: "history", read: false }]);
  await search(a.as, "f_ben", "math");
  expect(await missed(b.as)).toEqual([]);
  await leave(a.as);
  expect(await missed(b.as)).toMatchObject([{ detail: "math" }]);
  expect(await missed(a.as)).toEqual([]);

  // Someone who said no knows about it.
  const { code } = await search(a.as, "f_ben");
  await b.as("DELETE", `/api/battles/challenges/${code}`);
  await leave(a.as);
  expect(await missed(b.as)).toEqual([]);

  // A closed browser says nothing, so it is noticed when the friend comes by.
  await search(a.as, "f_ben");
  await db.update(battleQueue).set({ seenAt: new Date(Date.now() - 3 * 60 * 1000) }).where(eq(battleQueue.userId, a.id));
  expect(await json(b.as("GET", "/api/battles/challenges"))).toEqual([]);
  expect(await missed(b.as)).toHaveLength(1);

  // Challenging back and playing settles it.
  const back = await search(b.as, "f_ana");
  expect(await status(a.as("POST", "/api/battles/join", { code: back.code, timeZone }))).toBe(201);
  expect([...(await missed(a.as)), ...(await missed(b.as))]).toEqual([]);
});

it("says nothing about a challenge once they are no longer friends", async () => {
  const [a, b] = await joinFriends();
  await a.as("POST", "/api/battles/search", { subject: "history", friend: true, challenge: "f_ben", timeZone });
  await b.as("PUT", "/api/blocks/f_ana");
  await a.as("DELETE", "/api/battles/search");
  expect(await newsOf(b.as)).toEqual([]);
});

it("never matches someone with a person they blocked", async () => {
  const [a, b] = [await join(ana, "f_ana"), await join(ben, "f_ben")];
  await b.as("PUT", "/api/blocks/f_ana");
  const search = async ({ as }: typeof a) =>
    battleSearchSchema.parse(await json(as("POST", "/api/battles/search", { subject: "technology", friend: false, timeZone })));
  await search(a);
  expect((await search(b)).battleId).toBeNull();
  await b.as("DELETE", "/api/blocks/f_ana");
  expect((await search(b)).battleId).not.toBeNull();
});

it("finds people by a close name, and suggests others", async () => {
  const [a, b, c] = [await join(ana, "f_ana"), await join(ben, "f_ben"), await join(cy, "f_cy")];
  // A made-up name, because test files share a database.
  const crowdOf = ["Zorbeddie", "Zorbeddie Cruz", "Zorbeddy", "Marcus", "Hidden Zorbeddie", "Mia Zorbeddie"].map((name, index) => ({
    id: crypto.randomUUID(),
    name,
    email: crowd.replace("%", `${index}`),
  }));
  await db.insert(user).values(crowdOf);
  await db.insert(usernames).values(crowdOf.map(({ id }, index) => ({ userId: id, username: `f_crowd_${index}`, listed: index !== 4 })));
  const find = async (search = "", as = a.as) => personListSchema.parse(await json(as("GET", `/api/people?${new URLSearchParams({ search })}`)));
  expect((await find("Zorbeddie")).map(({ name }) => name)).toEqual(["Zorbeddie", "Zorbeddie Cruz", "Mia Zorbeddie", "Zorbeddy"]);
  // Their banner comes along, their own picture too, without mixing it up with their profile picture.
  const [first, second] = crowdOf.map(({ id }) => id) as [string, string];
  const pictureId = crypto.randomUUID();
  await db.insert(studentLook).values([{ userId: first, banner: "own" }, { userId: second, banner: "sunset" }]);
  await db.insert(picture).values({ id: pictureId, userId: first, kind: "banner" });
  expect(await find("Zorbeddie")).toMatchObject([
    { banner: "own", bannerPicture: pictureId, avatar: null },
    { banner: "sunset", bannerPicture: null },
    { banner: null, bannerPicture: null },
    { banner: null },
  ]);
  // Someone who doesn't want to be listed is only found by their exact username.
  expect(names(await find("@F_Crowd_4"))[0]).toBe("f_crowd_4");
  expect(names(await find("f_crowd_"))).not.toContain("f_crowd_4");
  expect(await find("%")).toEqual([]);

  expect(await find()).toEqual([]);
  const suggest = async () => suggestionListSchema.parse(await json(a.as("GET", "/api/friend-suggestions")));
  const everyone = async () => new Set((await Promise.all(Array.from({ length: 12 }, suggest))).flatMap(names));
  expect((await suggest()).length).toBeLessThanOrEqual(PEOPLE_SHOWN);
  await a.as("PUT", "/api/friends/f_ben");
  await c.as("PUT", "/api/blocks/f_ana");
  const seen = await everyone();
  expect(seen.size).toBeGreaterThan(0);
  for (const hidden of ["f_ana", "f_ben", "f_cy", "f_crowd_4"]) expect(seen).not.toContain(hidden);
  // A search still finds people the student knows, but nobody who blocked them.
  expect(names(await find("f_ben"))[0]).toBe("f_ben");
  expect(names(await find("f_cy"))).not.toContain("f_cy");

  expect((await friendsOf(b.as)).listed).toBe(true);
  expect(await status(b.as("PUT", "/api/username/listed", { listed: false }))).toBe(200);
  expect((await friendsOf(b.as)).listed).toBe(false);
  await b.as("PUT", "/api/username", { username: "f_ben2" });
  expect((await friendsOf(b.as)).listed).toBe(false);
});

it("shows friends who is online, unless they hide it", async () => {
  const [a, b] = await joinFriends();
  const seen = async () => (await friendsOf(a.as)).friends[0]?.online;
  expect(await seen()).toBe(false);
  expect(await status(b.as("PUT", "/api/presence"))).toBe(200);
  expect(await seen()).toBe(true);
  // A sign counts for a while only.
  await db.update(usernames).set({ onlineAt: new Date(Date.now() - 80_000) }).where(eq(usernames.userId, b.id));
  expect(await seen()).toBe(false);
  await b.as("PUT", "/api/presence");
  expect(await status(b.as("PUT", "/api/username/online", { showOnline: false }))).toBe(200);
  expect(await seen()).toBe(false);
  await b.as("PUT", "/api/presence");
  expect(await seen()).toBe(false);
  expect((await db.select().from(usernames).where(eq(usernames.userId, b.id)))[0]?.onlineAt).toBeNull();
  expect((await friendsOf(b.as)).showOnline).toBe(false);
});

it("ranks friends by this week's XP, without those who hide it", async () => {
  const [a, b] = await joinFriends();
  const ranking = async (as = a.as) => weeklyRankingSchema.parse(await json(as("GET", `/api/weekly-ranking?timeZone=${timeZone}`)));
  const short = async (as = a.as) => (await ranking(as)).map(({ username, xp, place, isMe }) => [username, xp, place, isMe]);
  expect(await short()).toEqual([["f_ana", 0, 1, true], ["f_ben", 0, 1, false]]);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
  const monday = mondayOf(today);
  await db.insert(studyDay).values([
    { userId: a.id, date: today, xp: 30 },
    { userId: a.id, date: addDays(monday, -1), xp: 500 },
    { userId: b.id, date: monday, xp: 40 },
  ]);
  expect(await short()).toEqual([["f_ben", 40, 1, false], ["f_ana", 30, 2, true]]);
  for (const part of ["level", "streak"]) {
    await b.as("PUT", "/api/profile-privacy", { ...DEFAULT_PRIVACY, [part]: "me" });
    expect(await short()).toEqual([["f_ana", 30, 1, true]]);
    // They still see themselves.
    expect(await short(b.as)).toEqual([["f_ben", 40, 1, true], ["f_ana", 30, 2, false]]);
  }
});

it("reads one notification without the others", async () => {
  const [a] = await joinFriends();
  await db.insert(notification).values([{ userId: a.id, kind: "level_up", detail: "2" }, { userId: a.id, kind: "level_up", detail: "3" }]);
  const [first] = (await newsOf(a.as)).filter(({ detail }) => detail === "2");
  // Someone else can't read it for them.
  const c = await join(cy, "f_cy");
  await c.as("POST", `/api/notifications/${first?.id}/read`);
  expect((await newsOf(a.as)).some(({ read }) => read)).toBe(false);
  expect(await status(a.as("POST", `/api/notifications/${first?.id}/read`))).toBe(200);
  expect((await newsOf(a.as)).filter(({ read }) => read).map(({ id }) => id)).toEqual([first?.id]);
});

it("starts a rematch as soon as both ask for it", async () => {
  const [a, b] = await joinFriends();
  const ask = async (as: Student, challenge: string, subject = "science") =>
    battleSearchSchema.parse(await json(as("POST", "/api/battles/search", { subject, friend: true, challenge, timeZone })));
  expect((await ask(a.as, "f_ben")).battleId).toBeNull();
  // Another subject isn't the same battle.
  expect((await ask(b.as, "f_ana", "history")).battleId).toBeNull();
  const { battleId } = await ask(b.as, "f_ana");
  expect(battleId).not.toBeNull();
  expect((await ask(a.as, "f_ben")).battleId).toBe(battleId);
  const read = async (as: Student) => battleSchema.parse(await json(as("GET", `/api/battles/${battleId}`)));
  expect((await read(a.as)).rematch).toBeNull();
  await a.as("POST", `/api/battles/${battleId}/give-up`);
  expect((await read(a.as)).rematch).toBe("f_ben");
  await a.as("DELETE", "/api/friends/f_ben");
  expect((await read(a.as)).rematch).toBeNull();
});

it("lets a student take no requests, and still ask others", async () => {
  const [a, b] = [await join(ana, "f_ana"), await join(ben, "f_ben")];
  expect(await status(b.as("PUT", "/api/username/requests", { takesRequests: false }))).toBe(200);
  expect((await friendsOf(b.as)).takesRequests).toBe(false);
  expect((await visit(a.as, "f_ben")).canAsk).toBe(false);
  expect(await status(a.as("PUT", "/api/friends/f_ben"))).toBe(409);
  expect(await newsOf(b.as)).toEqual([]);
  expect(await status(b.as("PUT", "/api/friends/f_ana"))).toBe(200);
  expect(await status(a.as("PUT", "/api/friends/f_ben"))).toBe(200);
  expect((await friendsOf(b.as)).friends).toHaveLength(1);
});

it("suggests people with friends in common first", async () => {
  const [a, b] = await joinFriends();
  const people = ["one", "two", "shy", "closed", "asked", "declined"].map((key, index) => ({ key, id: crypto.randomUUID(), name: "Crowd", email: crowd.replace("%", `m${index}`) }));
  await db.insert(user).values(people.map(({ id, name, email }) => ({ id, name, email })));
  await db.insert(usernames).values(people.map(({ id, key }) => ({ userId: id, username: `f_${key}`, listed: key !== "shy", takesRequests: key !== "closed" })));
  const idOf = (key: string) => people.find((person) => person.key === key)?.id ?? "";
  const acceptedAt = new Date();
  await db.insert(friendship).values([
    ...people.map(({ id }, index) => (index % 2 ? { userId: id, friendId: b.id, acceptedAt } : { userId: b.id, friendId: id, acceptedAt })),
    // A second friend in common with "two". A request that waits isn't a friend.
    { userId: a.id, friendId: idOf("asked"), acceptedAt: null },
  ]);
  const c = await join(cy, "f_cy");
  await db.insert(friendship).values([{ userId: a.id, friendId: c.id, acceptedAt }, { userId: idOf("two"), friendId: c.id, acceptedAt }, { userId: idOf("one"), friendId: c.id }]);
  await db.insert(declinedRequest).values({ userId: a.id, declinedBy: idOf("declined") });
  const suggestions = suggestionListSchema.parse(await json(a.as("GET", "/api/friend-suggestions")));
  expect(suggestions.filter(({ mutual }) => mutual > 0).map(({ username, mutual }) => [username, mutual])).toEqual([["f_two", 2], ["f_one", 1]]);
  expect(suggestions.slice(0, 2).map(({ username }) => username)).toEqual(["f_two", "f_one"]);
  expect(suggestions.length).toBeLessThanOrEqual(PEOPLE_SHOWN);
});

it("shows how someone did against friends, and hides friends who don't want that", async () => {
  const [a, b] = await joinFriends();
  const c = await join(cy, "f_cy");
  await a.as("PUT", "/api/friends/f_cy");
  await c.as("PUT", "/api/friends/f_ana");
  const play = async (outcome: "win" | "loss" | null) => {
    const now = new Date();
    const [row] = await db.insert(battle).values({ subject: "math", friend: true, rated: false, questionIds: [], createdAt: now, startsAt: now, finishedAt: outcome && now }).returning();
    const shared = { battleId: row?.id ?? "", timeZone, seenAt: now, mmrBefore: 0 };
    await db.insert(battlePlayer).values([{ ...shared, userId: a.id, outcome }, { ...shared, userId: b.id, outcome: outcome && (outcome === "win" ? "loss" : "win") }]);
  };
  for (const outcome of ["win", "win", "loss", null] as const) await play(outcome);
  const rivals = async (as: Student, of = "f_ana") => (await visit(as, of)).card.rivals?.map(({ username, wins, losses, draws, isMe }) => [username, wins, losses, draws, isMe]);
  const seen = [["f_ben", 2, 1, 0, false]];
  expect(await rivals(c.as)).toEqual(seen);
  expect(await rivals(b.as)).toEqual([["f_ben", 2, 1, 0, true]]);
  expect(await rivals(c.as, "f_ben")).toBeUndefined();

  // Kept to themselves.
  await b.as("PUT", "/api/profile-privacy", { ...DEFAULT_PRIVACY, battles: "me" });
  expect(await rivals(c.as)).toEqual([]);
  expect(await rivals(a.as)).toEqual(seen);
  await b.as("PUT", "/api/profile-privacy", DEFAULT_PRIVACY);
  // Doesn't want to be come across.
  await b.as("PUT", "/api/username/listed", { listed: false });
  expect(await rivals(c.as)).toEqual([]);
  await b.as("PUT", "/api/username/listed", { listed: true });
  expect(await rivals(c.as)).toEqual(seen);
  await b.as("PUT", "/api/blocks/f_cy");
  expect(await rivals(c.as)).toEqual([]);
  // No longer friends.
  await a.as("DELETE", "/api/friends/f_ben");
  expect(await rivals(a.as)).toEqual([]);
});
