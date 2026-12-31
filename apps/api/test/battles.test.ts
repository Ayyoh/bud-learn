import {
  BATTLE_QUESTIONS,
  type Battle,
  battleOverviewSchema,
  battleRefSchema,
  battleSchema,
  battleSearchSchema,
  type BattleSubject,
  battleSubjects,
  QUESTION_SECONDS,
  rankOf,
  ranks,
  rewardsSchema,
} from "@budlearn/contracts";
import { eq, inArray, ne } from "drizzle-orm";
import { afterAll, beforeEach, expect, it } from "vitest";
import { createFeatures } from "../src/features.ts";
import { battleQuestion, battleQuestionRequest, battleRating, user } from "../src/infra/db/schema.ts";
import { mmrChange } from "../src/modules/battles/rating.ts";
import { createBattleRepository } from "../src/modules/battles/repository.ts";
import { createBattlesFeature } from "../src/modules/battles/index.ts";
import { starterQuestions } from "../src/modules/battles/starter.ts";
import { createFriendsFeature } from "../src/modules/friends/index.ts";
import { createNotificationsFeature } from "../src/modules/notifications/index.ts";
import { createPeopleFeature } from "../src/modules/people/index.ts";
import { createPicturesFeature } from "../src/modules/pictures/index.ts";
import { createRewardsFeature } from "../src/modules/rewards/index.ts";
import { createShopFeature } from "../src/modules/shop/index.ts";
import { createTestApp } from "./harness.ts";
import type { Student } from "./study.ts";

const { db, dependencies, close, signUp, removeUsers, authorScript, summaryScript } = createTestApp();
const [ana, ben, cy] = ["battle-ana@example.com", "battle-ben@example.com", "battle-cy@example.com"] as const;
beforeEach(async () => {
  await removeUsers(ana, ben, cy);
  await db.delete(battleQuestionRequest);
});
afterAll(close);

const people = createPeopleFeature(dependencies);
const notifications = createNotificationsFeature(dependencies, { people });
const rewards = createRewardsFeature(dependencies, { notifications });
const shop = createShopFeature(dependencies, { rewards });
const friends = createFriendsFeature(dependencies, { people, notifications });
const pictures = createPicturesFeature(dependencies, { shop });
const { service } = createBattlesFeature(dependencies, { rewards, shop, pictures, people, friends, notifications });

const timeZone = "Asia/Manila";
const start = new Date("2026-06-01T04:00:00Z");
/** Seconds after the start. */
const at = (seconds: number) => new Date(start.getTime() + seconds * 1000);

async function join(email: string, mmr = 0) {
  const as = await signUp(email);
  const [row] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
  if (!row) throw new Error("No such student");
  if (mmr > 0) await db.insert(battleRating).values({ userId: row.id, mmr, best: mmr });
  return { as, id: row.id };
}
const search = (id: string, seconds: number, subject: BattleSubject = "math", friend = false) =>
  service.search(id, { subject, friend, timeZone }, at(seconds));
const answerKey = async () => new Map((await db.select().from(battleQuestion)).map(({ prompt, answer }) => [prompt, answer]));

/** Answers the open question, right or wrong. */
async function play(id: string, battleId: string, seconds: number, right: boolean): Promise<Battle> {
  const { question } = await service.find(id, battleId, at(seconds));
  if (!question) throw new Error("No question was shown");
  const answer = (await answerKey()).get(question.prompt);
  const response = question.options.find((option) => (option === answer) === right) ?? "";
  return service.answer(id, battleId, { position: question.position, response }, at(seconds));
}
async function matched(one: string, other: string, seconds = 0, subject: BattleSubject = "math") {
  await search(one, seconds, subject);
  const { battleId } = await search(other, seconds, subject);
  if (!battleId) throw new Error("Nobody was found");
  return battleId;
}

it("gives every rank its hundred points, and lets the last go on forever", () => {
  expect(ranks).toHaveLength(10);
  expect([0, 99, 100, 899, 900, 5000].map((mmr) => rankOf(mmr).rank.name)).toEqual(["Novice", "Novice", "Apprentice", "Sage", "Luminary", "Luminary"]);
  expect([0, 33, 34, 66, 67, 99, 100].map((mmr) => rankOf(mmr).name)).toEqual([
    ...["Novice I", "Novice I", "Novice II", "Novice II", "Novice III", "Novice III", "Apprentice I"],
  ]);
  expect(rankOf(150)).toMatchObject({ division: 2, from: 134, next: { name: "Apprentice III", from: 167 } });
  expect(rankOf(899).next).toEqual({ name: "Luminary", from: 900 });
  expect(rankOf(950)).toMatchObject({ name: "Luminary", division: null, from: 900, next: null });
  // Every division starts exactly where the one before says it does.
  for (let mmr = 1; mmr <= 900; mmr += 1) {
    const [before, after] = [rankOf(mmr - 1), rankOf(mmr)];
    if (after.step !== before.step) expect(before.next).toEqual({ name: after.name, from: mmr });
    expect(after.step - before.step).toBe(after.from === mmr ? 1 : 0);
  }
});

it("moves between 0 and 20 points, more for beating someone stronger, and never below zero", () => {
  expect([mmrChange(300, 300, "win"), mmrChange(300, 300, "loss"), mmrChange(300, 300, "draw")]).toEqual([10, -10, 0]);
  expect(mmrChange(0, 400, "win")).toBe(18);
  expect(mmrChange(400, 0, "win")).toBe(2);
  expect(mmrChange(5000, 0, "win")).toBe(1);
  expect(mmrChange(5000, 0, "loss")).toBe(-20);
  expect([mmrChange(0, 0, "loss"), mmrChange(4, 0, "loss")]).toEqual([0, -4]);
});

it("has starter questions with one right answer each", () => {
  for (const { key } of battleSubjects) {
    expect(starterQuestions[key].length).toBeGreaterThanOrEqual(2 * BATTLE_QUESTIONS);
    for (const [prompt, explanation, answer, ...wrong] of starterQuestions[key]) {
      expect(explanation, prompt).toBeTruthy();
      expect([0, 3], prompt).toContain(wrong.length);
      expect(new Set([answer, ...wrong]).size, prompt).toBe(wrong.length + 1);
      if (wrong.length === 0) expect(["True", "False"], prompt).toContain(answer);
    }
  }
});

it("plays a battle from start to end, and moves MMR once", async () => {
  const [one, two] = [await join(ana), await join(ben, 40)];
  const battleId = await matched(one.id, two.id);
  // Both are sent to the same battle, and nobody else can look at it.
  expect((await search(one.id, 1)).battleId).toBe(battleId);
  const stranger = await join(cy);
  expect((await stranger.as("GET", `/api/battles/${battleId}`)).status).toBe(404);

  const early = await service.find(one.id, battleId, at(2));
  expect(early).toMatchObject({ question: null, nextAt: at(5).toISOString() });
  const shown = await service.find(one.id, battleId, at(6));
  // It opened at the same time for both, whenever they ask.
  expect(shown.question).toMatchObject({ position: 0, response: null, closesAt: at(5 + QUESTION_SECONDS).toISOString() });
  expect((await service.find(two.id, battleId, at(9))).question).toEqual(shown.question);
  expect(JSON.stringify(shown)).not.toContain("correctAnswer");
  await expect(service.answer(one.id, battleId, { position: 0, response: "nonsense" }, at(9))).rejects.toThrow("Choose one");

  // The first to answer waits, and neither learns how it went until both have answered.
  const first = await play(one.id, battleId, 15, true);
  expect(first).toMatchObject({ nextAt: null, answers: [], question: { position: 0, response: expect.any(String) } });
  expect(first.me).toMatchObject({ answered: true, points: 0, marks: [] });
  const waiting = await service.find(two.id, battleId, at(17));
  expect(waiting.opponent).toMatchObject({ answered: true, points: 0, marks: [] });
  expect(waiting.question?.response).toBeNull();
  expect((await service.answer(one.id, battleId, { position: 1, response: "True" }, at(17))).question?.position).toBe(0);

  const both = await play(two.id, battleId, 18, false);
  expect(both).toMatchObject({ question: null, nextAt: at(21).toISOString(), opponent: { marks: [true], points: 125 } });
  expect(both.answers).toEqual([expect.objectContaining({ correct: false, explanation: expect.stringMatching(/./) })]);

  // Time runs out for one: it closes by itself, and an answer after that changes nothing.
  await play(two.id, battleId, 22, false);
  const late = await service.answer(one.id, battleId, { position: 1, response: "True" }, at(21 + QUESTION_SECONDS + 1));
  expect(late.answers[1]).toMatchObject({ response: null, correct: false, points: 0 });
  expect(late.nextAt).toBe(at(45).toISOString());

  for (let index = 2; index < BATTLE_QUESTIONS; index += 1) {
    const seconds = 45 + (index - 2) * 3;
    await play(one.id, battleId, seconds, true);
    expect((await play(two.id, battleId, seconds, false)).question).toBeNull();
  }
  const end = await service.find(one.id, battleId, at(70));
  const change = mmrChange(0, 40, "win");
  expect(end.result).toEqual({ outcome: "win", mmrChange: change, cutShort: false });
  expect((await service.find(two.id, battleId, at(70))).result).toEqual({ outcome: "loss", mmrChange: mmrChange(40, 0, "loss"), cutShort: false });

  const overview = battleOverviewSchema.parse(await (await one.as("GET", "/api/battles")).json());
  expect(overview.record).toEqual({ mmr: change, best: change, wins: 1, losses: 0, draws: 0 });
  expect(overview.activeId).toBeNull();
  expect(overview.recent).toEqual([expect.objectContaining({ id: battleId, outcome: "win", mmrChange: change, opponent: { name: "Test", points: 0 } })]);
  const { xp } = rewardsSchema.parse(await (await one.as("GET", `/api/rewards?timeZone=${timeZone}`)).json());
  expect(xp).toBe(10 * (BATTLE_QUESTIONS - 1));

  // Still readable for the other when one deletes their account.
  await removeUsers(ana);
  expect((await service.find(two.id, battleId, at(80))).opponent).toBeNull();
  // Plays every question, which takes a while when all the tests run together.
}, 20_000);

it("keeps a rank-up in the notifications, and says nothing about a loss", async () => {
  const [a, b] = [await join(ana, 32), await join(ben, 32)];
  const battleId = await matched(a.id, b.id);
  await service.giveUp(b.id, battleId, at(6));
  const newsOf = async ({ id }: typeof a) => (await notifications.service.list(id)).filter(({ kind }) => kind === "rank_up");
  const { mmr } = await service.record(a.id);
  expect(rankOf(mmr).name).toBe("Novice II");
  expect(await newsOf(a)).toMatchObject([{ kind: "rank_up", detail: String(mmr), read: false }]);
  expect(await newsOf(b)).toEqual([]);
});

it("ends when someone gives up or leaves, and decides by points when both do", async () => {
  const [one, two] = [await join(ana, 200), await join(ben, 200)];
  const given = await matched(one.id, two.id);
  await play(one.id, given, 6, true);
  const quit = await service.giveUp(one.id, given, at(12));
  // The answer the other was still thinking about counts too.
  expect(quit.me.marks).toEqual([true]);
  expect(quit.result).toEqual({ outcome: "loss", mmrChange: -10, cutShort: true });
  expect((await service.find(two.id, given, at(13))).result).toMatchObject({ outcome: "win", mmrChange: 10 });

  const left = await matched(one.id, two.id, 100);
  await service.find(two.id, left, at(140));
  expect((await service.find(two.id, left, at(144))).result).toBeNull();
  expect((await service.find(two.id, left, at(146))).result).toMatchObject({ outcome: "win", cutShort: true });

  const both = await matched(one.id, two.id, 1000);
  await play(one.id, both, 1006, true);
  const { activeId, recent } = await service.overview(one.id, at(5000));
  expect(activeId).toBeNull();
  expect(recent[0]).toMatchObject({ id: both, outcome: "win" });
});

it("looks for someone close in MMR first, and for anyone after a while", async () => {
  const [one, two, three] = [await join(ana), await join(ben, 350), await join(cy, 60)];
  expect(await search(one.id, 0)).toEqual({ battleId: null, code: null, declined: false });
  expect((await search(two.id, 1)).battleId).toBeNull();
  // In another subject.
  expect((await search(three.id, 1, "science")).battleId).toBeNull();
  await search(one.id, 8);
  await search(one.id, 16);
  await search(one.id, 24);
  expect((await search(two.id, 26)).battleId).not.toBeNull();

  // Someone who closed the page isn't matched.
  await search(three.id, 30);
  const fourth = await service.leave(two.id, at(31));
  expect(fourth).not.toBeNull();
  await service.giveUp(two.id, fourth ?? "", at(32));
  expect((await search(one.id, 41)).battleId).toBeNull();
  expect(await service.leave(one.id, at(42))).toBeNull();
  expect((await search(three.id, 43)).battleId).toBeNull();
});

it("never puts anyone in two battles when everyone searches at once", async () => {
  const students = [await join(ana), await join(ben), await join(cy)];
  const ask = async (as: Student) =>
    battleSearchSchema.parse(await (await as("POST", "/api/battles/search", { subject: "english", friend: false, timeZone })).json()).battleId;
  await Promise.all(students.map(({ as }) => ask(as)));
  const found = await Promise.all(students.map(({ as }) => ask(as)));
  const ids = found.filter((id) => id !== null);
  expect(ids).toHaveLength(2);
  expect(new Set(ids).size).toBe(1);
});

it("counts five battles against the same friend in a day, and never stops counting strangers", async () => {
  const [one, two] = [await join(ana), await join(ben)];
  const friendly = async (seconds: number) => {
    const { code } = await search(one.id, seconds, "history", true);
    expect(code).toMatch(/^[A-Z2-9]{6}$/);
    // The code stays the same while waiting, and strangers never get this battle.
    expect((await search(one.id, seconds + 1, "history", true)).code).toBe(code);
    await expect(service.join(one.id, { code: code ?? "", timeZone }, at(seconds + 1))).rejects.toThrow("your own code");
    const battleId = await service.join(two.id, { code: code ?? "", timeZone }, at(seconds + 2));
    return service.giveUp(two.id, battleId, at(seconds + 3));
  };
  await expect(service.join(two.id, { code: "ABC234", timeZone }, at(0))).rejects.toThrow("isn't open");
  for (let game = 0; game < 5; game += 1) expect((await friendly(game * 10)).rated).toBe(true);
  const { mmr } = (await service.overview(one.id, at(60))).record;
  expect(mmr).toBeGreaterThan(40);
  const sixth = await friendly(60);
  expect(sixth).toMatchObject({ rated: false, result: { outcome: "loss", mmrChange: 0 } });
  expect((await service.overview(one.id, at(70))).record).toMatchObject({ mmr, wins: 6 });

  const stranger = await matched(one.id, two.id, 80);
  expect((await service.giveUp(two.id, stranger, at(81))).rated).toBe(true);
  expect((await friendly(24 * 60 * 60 + 100)).rated).toBe(true);
});

it("shows questions the players haven't seen, and asks the worker for more", async () => {
  const [one, two] = [await join(ana), await join(ben)];
  const seen = new Set<string>();
  const subject = "geography";
  for (let game = 0; game < 2; game += 1) {
    const battleId = await matched(one.id, two.id, game * 100, subject);
    for (let index = 0; index < BATTLE_QUESTIONS; index += 1) {
      const seconds = game * 100 + 5 + index * 3;
      seen.add((await service.find(one.id, battleId, at(seconds))).question?.prompt ?? "");
      await play(one.id, battleId, seconds, true);
      await play(two.id, battleId, seconds, true);
    }
  }
  expect(seen.size).toBe(2 * BATTLE_QUESTIONS);

  // Other test files play battles in the same database, and ask for questions too.
  await db.delete(battleQuestionRequest).where(ne(battleQuestionRequest.subject, subject));
  const requests = await db.select().from(battleQuestionRequest).where(eq(battleQuestionRequest.subject, subject));
  expect(requests).toHaveLength(1);
  const draft = (question: string, options: string[], answer: string) => ({ question, options, answer, explanation: "Because." });
  const options = ["Lima", "Quito", "Bogota", "Caracas"];
  const rivers = ["Nile", "Congo", "Rhine", "Amazon"];
  const cities = ["Canberra", "Sydney", "Perth", "Hobart"];
  authorScript.reply = () => ({
    questions: [
      draft("Test: capital of Peru?", options, "Lima"),
      draft("Test: capital of Ecuador?", options, "Lima"),
      draft("Test: the answer is missing?", options, "Paris"),
      draft("Test: a river in Africa?", rivers, "Nile"),
      draft("What is the capital of AUSTRALIA", cities, "Canberra"),
    ],
  });
  // The second model disagrees about Ecuador, and finds two right answers for the river.
  const judge = (number: number, choices: string[], ...right: string[]) => ({
    number,
    options: choices.map((option) => ({ option, reason: "Because.", right: right.includes(option) })),
  });
  summaryScript.reply = () =>
    JSON.stringify({ questions: [judge(1, options, "Lima"), judge(2, options, "Quito"), judge(3, rivers, "Nile", "Congo"), judge(4, cities, "Canberra")] });
  const processor = createFeatures(dependencies).flatMap(({ processors = [] }) => processors).find(({ name }) => name === "battle questions");
  const added = ["Test: capital of Peru?", "Test: capital of Ecuador?", "Test: a river in Africa?"];
  // A run that failed may have left them.
  await db.delete(battleQuestion).where(inArray(battleQuestion.prompt, added));
  const before = await createBattleRepository(db).questionCount(subject);
  expect(await processor?.runNext()).toBe(true);
  // Only this subject's, because a battle in another file may have asked for more in the meantime.
  const [taken] = await db.select().from(battleQuestionRequest).where(eq(battleQuestionRequest.subject, subject));
  expect(taken?.takenAt).not.toBeNull();
  const rows = await db.select().from(battleQuestion).where(inArray(battleQuestion.prompt, added));
  expect(rows.map(({ prompt }) => prompt)).toEqual([added[0]]);
  expect(await createBattleRepository(db).questionCount(subject)).toBe(before + 1);
  await db.delete(battleQuestion).where(inArray(battleQuestion.prompt, added));
});

it("checks what is sent to it", async () => {
  const { as } = await join(ana);
  expect((await as("POST", "/api/battles/search", { subject: "magic", friend: false, timeZone })).status).toBe(400);
  expect((await as("POST", "/api/battles/join", { code: "abc", timeZone })).status).toBe(400);
  expect((await as("POST", "/api/battles/join", { code: "abc234", timeZone })).status).toBe(404);
  expect((await as("GET", `/api/battles/${crypto.randomUUID()}`)).status).toBe(404);
  expect(battleRefSchema.parse(await (await as("DELETE", "/api/battles/search")).json()).battleId).toBeNull();
  const { as: asBen } = await join(ben);
  await as("POST", "/api/battles/search", { subject: "math", friend: false, timeZone });
  const { battleId } = battleSearchSchema.parse(await (await asBen("POST", "/api/battles/search", { subject: "math", friend: false, timeZone })).json());
  expect(battleSchema.parse(await (await as("GET", `/api/battles/${battleId}`)).json()).opponent?.name).toBe("Test");
  expect((await as("POST", `/api/battles/${battleId}/answers`, { position: -1, response: "" })).status).toBe(400);
});
