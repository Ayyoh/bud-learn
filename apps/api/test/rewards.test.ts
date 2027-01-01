import { addDays, COINS, DAILY_XP_LIMIT, POWER_UP_PRICES, type PowerUp, levelOf, quizDetailSchema, REWARDED_TASKS_A_DAY, rewardsSchema } from "@budlearn/contracts";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it } from "vitest";
import { dayIn } from "../src/core/days.ts";
import { boost, flashcard, studyDay, studyTask, user, wallet } from "../src/infra/db/schema.ts";
import { createNotificationsFeature } from "../src/modules/notifications/index.ts";
import { createPeopleFeature } from "../src/modules/people/index.ts";
import { questsFor } from "../src/modules/rewards/quests.ts";
import { createRewardRepository, type Earned } from "../src/modules/rewards/repository.ts";
import { createRewardService } from "../src/modules/rewards/service.ts";
import { streakOf } from "../src/modules/rewards/streak.ts";
import { createTestApp } from "./harness.ts";
import { createSet, type Student } from "./study.ts";

const { db, dependencies, close, signUp, send, removeUsers } = createTestApp();
const [ana, ben] = ["rewards-ana@example.com", "rewards-ben@example.com"] as const;
beforeEach(() => removeUsers(ana, ben));
afterAll(close);

const timeZone = "Asia/Manila";
const today = () => dayIn(timeZone)(new Date());
const notifications = createNotificationsFeature(dependencies, { people: createPeopleFeature(dependencies) }).service;
const service = createRewardService(db, createRewardRepository(db), notifications);
const getRewards = async (as: Student) =>
  rewardsSchema.parse(await (await as("GET", `/api/rewards?timeZone=${timeZone}`)).json());
async function idOf(email: string) {
  const [row] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
  if (!row) throw new Error("No such student");
  return row.id;
}
const award = (userId: string, earned: Earned[], now?: Date) =>
  db.transaction((tx) => service.award(tx, userId, timeZone, earned, now));
const rightAnswers = (count: number): Earned[] =>
  Array.from({ length: count }, () => ({ kind: "answer", id: crypto.randomUUID(), xp: 10, counts: "rightAnswers" }));

async function makeQuiz(as: Student, size: number) {
  const question = { type: "true_false", prompt: "Q", explanation: "", answer: "True" };
  const id = await createSet(as, "/api/quizzes/own", {
    title: "Quiz",
    topicId: null,
    difficulty: "easy",
    questions: Array(size).fill(question),
  });
  const { questions } = quizDetailSchema.parse(await (await as("GET", `/api/quizzes/${id}`)).json());
  const answer = async (responses: string[], attemptId: string = crypto.randomUUID()) => {
    const answers = questions.map(({ id }, index) => ({ questionId: id, response: responses[index] ?? "" }));
    expect((await as("POST", `/api/quizzes/${id}/attempts`, { id: attemptId, answers, timeZone })).status).toBe(201);
  };
  return { id, answer };
}
const progressOf = ({ achievements }: Awaited<ReturnType<typeof getRewards>>, key: string) =>
  achievements.find((achievement) => achievement.key === key);

it("starts everyone at zero", async () => {
  expect((await send("GET", "/api/rewards?timeZone=UTC")).status).toBe(401);
  const as = await signUp(ana);
  expect((await as("GET", "/api/rewards?timeZone=Mars/Base")).status).toBe(400);
  const rewards = await getRewards(as);
  expect(rewards).toMatchObject({ xp: 0, coins: 0, todayXp: 0, streak: { current: 0, best: 0 } });
  expect(rewards.streak.week.map(({ date }) => date)).toEqual(Array.from({ length: 7 }, (_, index) => addDays(today(), index - 6)));
  expect(rewards.quests).toHaveLength(3);
  expect(rewards.achievements.every(({ unlockedAt }) => unlockedAt === null)).toBe(true);
});

it("rewards right answers once a day, and keeps them when the quiz is deleted", async () => {
  const [as, asBen] = [await signUp(ana), await signUp(ben)];
  const quiz = await makeQuiz(as, 5);
  const attemptId = crypto.randomUUID();
  await quiz.answer(["True", "True", "False"], attemptId);
  const first = await getRewards(as);
  expect(first).toMatchObject({ xp: 20, todayXp: 20, streak: { current: 1, best: 1 } });
  expect(progressOf(first, "first_quiz")?.unlockedAt).not.toBeNull();
  expect(progressOf(first, "perfect_1")?.unlockedAt).toBeNull();

  // The same attempt sent again, then the same answers in a new one.
  await quiz.answer(["True", "True", "False"], attemptId);
  await quiz.answer(["True", "True", "False"]);
  expect(await getRewards(as)).toEqual(first);

  // Only the three that are newly right count.
  await quiz.answer(Array(5).fill("True"));
  const perfect = await getRewards(as);
  expect(perfect.xp).toBe(50);
  expect(progressOf(perfect, "answers_100")?.progress).toBe(5);
  expect(progressOf(perfect, "quizzes_25")?.progress).toBe(1);
  expect(progressOf(perfect, "perfect_1")?.unlockedAt).not.toBeNull();

  expect((await as("DELETE", `/api/quizzes/${quiz.id}`)).status).toBe(200);
  expect(await getRewards(as)).toEqual(perfect);
  expect((await getRewards(asBen)).xp).toBe(0);
});

it("gives nothing for a blank quiz, and no perfect score for a tiny one", async () => {
  const as = await signUp(ana);
  await (await makeQuiz(as, 5)).answer([]);
  const blank = await getRewards(as);
  expect(blank).toMatchObject({ xp: 0, coins: 0 });
  expect(progressOf(blank, "first_quiz")?.progress).toBe(0);
  await (await makeQuiz(as, 1)).answer(["True"]);
  const tiny = await getRewards(as);
  expect(progressOf(tiny, "first_quiz")?.progress).toBe(1);
  expect(progressOf(tiny, "perfect_1")?.progress).toBe(0);
});

it("rewards each card once a day, and planner steps once ever and up to a limit", async () => {
  const as = await signUp(ana);
  const card = { front: "F", back: "B", difficulty: "easy" };
  const deck = await createSet(as, "/api/decks/own", { title: "Deck", topicId: null, cards: [card, card] });
  const cards = await db.select({ id: flashcard.id }).from(flashcard).where(eq(flashcard.setId, deck));
  const rate = (id: string | undefined, rating: string) =>
    as("POST", `/api/flashcards/${id}/reviews`, { id: crypto.randomUUID(), rating, timeZone });
  await rate(cards[0]?.id, "again");
  await rate(cards[0]?.id, "good");
  await rate(cards[1]?.id, "good");
  expect((await getRewards(as)).xp).toBe(4);

  const step = { date: today(), time: null, activity: "study", focus: "read", minutes: 20, topicId: null };
  const tasks = Array(REWARDED_TASKS_A_DAY + 1).fill(step);
  await as("POST", "/api/schedules", { by: "own", title: "Week", startDate: today(), endDate: today(), tasks });
  const steps = await db.select({ id: studyTask.id }).from(studyTask).where(eq(studyTask.userId, await idOf(ana)));
  const tick = (id: string | undefined, done: boolean) => as("PATCH", `/api/study-tasks/${id}`, { done, timeZone });
  for (const done of [true, false, true]) await tick(steps[0]?.id, done);
  expect((await getRewards(as)).xp).toBe(14);
  for (const { id } of steps) await tick(id, true);
  expect((await getRewards(as)).xp).toBe(4 + REWARDED_TASKS_A_DAY * 10);
  // Not on another day either.
  await award(await idOf(ana), [{ kind: "task", id: steps[0]?.id ?? "", xp: 10, counts: "tasks" }], new Date(Date.now() + 86_400_000));
  expect((await getRewards(as)).xp).toBe(4 + REWARDED_TASKS_A_DAY * 10);
});

it("stops at the daily limit, even when a lot arrives at once", async () => {
  const as = await signUp(ana);
  const id = await idOf(ana);
  await Promise.all(Array.from({ length: 5 }, () => award(id, rightAnswers(8))));
  const rewards = await getRewards(as);
  expect(rewards.xp).toBe(DAILY_XP_LIMIT);
  // What went over the limit still counts as work done.
  expect(progressOf(rewards, "answers_100")?.progress).toBe(40);
});

it("pays coins for quests, levels and achievements, once each", async () => {
  const as = await signUp(ana);
  const id = await idOf(ana);
  // A step, quiz, cards and answers that together finish any three quests: 10 + 15 * 2 + 10 * 10 XP.
  const item = (kind: Earned["kind"], xp: number, counts: Earned["counts"]): Earned => ({ kind, id: crypto.randomUUID(), xp, counts });
  const work = [
    item("task", 10, "tasks"),
    item("quiz", 0, "quizzes"),
    item("good_quiz", 0, "goodQuizzes"),
    ...Array.from({ length: 15 }, () => item("card", 2, "cards")),
    ...rightAnswers(10),
  ];
  await award(id, work);
  await award(id, work);
  const rewards = await getRewards(as);
  expect(rewards.quests.every(({ progress, target }) => progress === target)).toBe(true);
  expect(levelOf(rewards.xp).level).toBe(2);
  expect(rewards.achievements.filter(({ unlockedAt }) => unlockedAt).map(({ key }) => key)).toEqual(["first_quiz"]);
  // Both came at the same moment.
  const news = (await notifications.list(id)).map(({ kind, detail }) => `${kind} ${detail}`);
  expect(news.sort()).toEqual(["achievement first_quiz", "level_up 2"]);
  expect(rewards.coins).toBe(3 * COINS.quest + COINS.allQuests + COINS.levelUp + COINS.achievement);
});

it("counts the day where the student is, and unlocks streaks", async () => {
  const as = await signUp(ana);
  const id = await idOf(ana);
  const yesterday = addDays(today(), -1);
  await db.insert(studyDay).values([
    { userId: id, date: addDays(today(), -2), xp: 20 },
    { userId: id, date: yesterday, xp: 19 },
  ]);
  expect((await getRewards(as)).streak).toMatchObject({ current: 0, best: 1 });
  // 23:30 yesterday in Manila.
  await award(id, rightAnswers(1), new Date(`${yesterday}T15:30:00Z`));
  expect((await getRewards(as)).streak).toMatchObject({ current: 2, best: 2 });
  await award(id, rightAnswers(2));
  const rewards = await getRewards(as);
  expect(rewards.streak).toMatchObject({ current: 3, best: 3 });
  expect(rewards.streak.week.map(({ done }) => done)).toEqual([false, false, false, false, true, true, true]);
  expect(progressOf(rewards, "streak_3")?.unlockedAt).not.toBeNull();
});

it("works out streaks, levels and quests", () => {
  const days = ["2026-02-26", "2026-02-27", "2026-02-28", "2026-03-01", "2026-03-04"];
  expect(streakOf(days, [], "2026-03-04")).toEqual({ current: 1, best: 4 });
  expect(streakOf(days, [], "2026-03-05")).toEqual({ current: 1, best: 4 });
  expect(streakOf(days, [], "2026-03-06")).toEqual({ current: 0, best: 4 });
  expect(streakOf([], [], "2026-03-06")).toEqual({ current: 0, best: 0 });

  expect([0, 99, 100, 299, 300, 600].map((xp) => levelOf(xp).level)).toEqual([1, 1, 2, 2, 3, 4]);
  expect(levelOf(150)).toEqual({ level: 2, earned: 50, needed: 200 });

  expect(questsFor("a", "2026-03-01")).toEqual(questsFor("a", "2026-03-01"));
  const month = Array.from({ length: 30 }, (_, index) => JSON.stringify(questsFor("a", addDays("2026-03-01", index))));
  expect(new Set(month).size).toBeGreaterThan(5);
});

it("doubles XP for an hour, up to the daily limit, and quest coins for the day", async () => {
  await signUp(ana);
  const userId = await idOf(ana);
  await db.insert(wallet).values({ userId, coins: 1000 });
  // Noon, so that an hour later is the same day.
  const noon = new Date(`${today()}T12:00:00+08:00`);
  const later = (minutes: number) => new Date(noon.getTime() + minutes * 60_000);
  const buy = (powerUp: PowerUp, now: Date, id: string = crypto.randomUUID()) => service.buyPowerUp(userId, { id, powerUp, timeZone }, now);
  const state = (now: Date) => service.peek(userId, timeZone, now);
  const count = () => db.$count(boost, eq(boost.userId, userId));

  const id = crypto.randomUUID();
  await buy("xp_boost", noon, id);
  await buy("xp_boost", noon, id);
  expect(await count()).toBe(1);
  expect(await state(noon)).toMatchObject({ coins: 1000 - POWER_UP_PRICES.xp_boost, boosts: { xpUntil: later(60).toISOString(), quests: false } });
  await expect(buy("xp_boost", later(1))).rejects.toThrow("on already");
  await award(userId, rightAnswers(2), later(59));
  expect((await state(noon)).todayXp).toBe(40);
  await award(userId, rightAnswers(2), later(60));
  const after = await state(later(60));
  expect(after).toMatchObject({ todayXp: 60, boosts: { xpUntil: null } });

  await buy("quest_boost", later(61));
  await expect(buy("quest_boost", later(62))).rejects.toThrow("on already");
  expect((await state(later(61))).boosts.quests).toBe(true);
  expect((await state(later(60 * 24))).boosts.quests).toBe(false);

  await buy("xp_boost", later(63));
  await award(userId, rightAnswers(40), later(64));
  expect((await state(later(64))).todayXp).toBe(DAILY_XP_LIMIT);
  await expect(buy("xp_boost", later(200))).rejects.toThrow("all the XP");
});

it("pays twice for quests while they are boosted, and doesn't sell that once they are done", async () => {
  const coinsFor = async (email: string, boosted: boolean) => {
    await signUp(email);
    const userId = await idOf(email);
    await db.insert(wallet).values({ userId, coins: 100 });
    const quests = questsFor(userId, today());
    // All but the last step of every quest, so that only quests pay.
    const [first] = quests;
    if (!first) throw new Error("No quests");
    await db.insert(studyDay).values({ userId, date: today(), xp: 60, quizzes: 1, goodQuizzes: 1, cards: 15, tasks: 1, rightAnswers: 10, [first.metric]: first.target - 1 });
    if (boosted) await service.buyPowerUp(userId, { id: crypto.randomUUID(), powerUp: "quest_boost", timeZone });
    const before = (await service.peek(userId, timeZone)).coins;
    const counts = first.metric === "xp" ? null : first.metric;
    await award(userId, [{ kind: "answer", id: crypto.randomUUID(), xp: 0, counts }]);
    const { coins, achievements } = await service.peek(userId, timeZone);
    await expect(service.buyPowerUp(userId, { id: crypto.randomUUID(), powerUp: "quest_boost", timeZone })).rejects.toThrow(boosted ? "on already" : "finished today's quests");
    return coins - before - achievements.filter(({ unlockedAt }) => unlockedAt).length * COINS.achievement;
  };
  const normal = COINS.quest + COINS.allQuests;
  expect(await coinsFor(ana, false)).toBe(normal);
  expect(await coinsFor(ben, true)).toBe(normal * 2);
});
