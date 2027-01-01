import { addDays, banners, DEFAULT_PRIVACY, MAX_FREEZES, outfits, PLAIN_LOOK, POWER_UP_PRICES, type PowerUp, profileCardSchema, rewardsSchema, wardrobeSchema } from "@budlearn/contracts";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it } from "vitest";
import { dayIn } from "../src/core/days.ts";
import { streakFreeze, studyDay, unlockedAchievement, user, wallet } from "../src/infra/db/schema.ts";
import { measureSubjects } from "../src/modules/progress/mastery.ts";
import { coverMissedDays, lostStreakOf, streakOf } from "../src/modules/rewards/streak.ts";
import { createTestApp } from "./harness.ts";
import { type Student } from "./study.ts";

const { db, close, signUp, removeUsers } = createTestApp();
const [ana, ben] = ["shop-ana@example.com", "shop-ben@example.com"] as const;
beforeEach(() => removeUsers(ana, ben));
afterAll(close);

const timeZone = "Asia/Manila";
const today = () => dayIn(timeZone)(new Date());
const json = async (response: Response | Promise<Response>) => (await response).json();
const getRewards = async (as: Student) => rewardsSchema.parse(await json(as("GET", `/api/rewards?timeZone=${timeZone}`)));
const getWardrobe = async (as: Student) => wardrobeSchema.parse(await json(as("GET", "/api/wardrobe")));
const getCard = async (as: Student, viewer: string) =>
  profileCardSchema.parse(await json(as("GET", `/api/profile-card?as=${viewer}&timeZone=${timeZone}`)));
const buyPowerUp = (as: Student, powerUp: PowerUp, id: string = crypto.randomUUID()) =>
  as("POST", "/api/power-ups", { id, powerUp, timeZone });
async function join(email: string, coins: number) {
  const as = await signUp(email);
  const [row] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
  if (!row) throw new Error("No such student");
  await db.insert(wallet).values({ userId: row.id, coins });
  return { as, id: row.id };
}

it("sells an item once, puts it on, and never lets coins go below zero", async () => {
  const { as } = await join(ana, 130);
  const buy = (item: string) => as("POST", "/api/wardrobe/items", { item });
  expect(await getWardrobe(as)).toEqual({ owned: [], look: PLAIN_LOOK });
  expect((await buy("nothing")).status).toBe(400);
  const refused = await buy("gold");
  expect(refused.status).toBe(409);
  expect(JSON.stringify(await refused.json())).toContain("You need 220 more coins.");
  expect(await getWardrobe(as)).toEqual({ owned: [], look: PLAIN_LOOK });

  // Ember and Ocean cost 120 each, so only one of them can go through. Asking for one twice pays once.
  const statuses = (await Promise.all(["ember", "ember", "ocean"].map(buy))).map(({ status }) => status);
  expect(statuses.filter((status) => status === 409).length).toBeGreaterThan(0);
  const { owned, look } = await getWardrobe(as);
  expect(owned).toHaveLength(1);
  expect(look).toEqual({ ...PLAIN_LOOK, border: owned[0] });
  // What was left, and 25 for the first thing bought.
  expect((await getRewards(as)).coins).toBe(35);

  const wear = (border: string | null) => as("PUT", "/api/wardrobe/look", { ...PLAIN_LOOK, border });
  expect((await wear("aurora")).status).toBe(400);
  expect((await wear(null)).status).toBe(200);
  expect(await getWardrobe(as)).toEqual({ owned, look: PLAIN_LOOK });
});

it("keeps a streak alive with a freeze, but doesn't bring back one that is lost", async () => {
  const { as, id } = await join(ana, 500);
  const buyFreeze = (freezeId?: string) => buyPowerUp(as, "freeze", freezeId);
  const studied = (daysAgo: number) => ({ userId: id, date: addDays(today(), -daysAgo), xp: 20 });
  await db.insert(studyDay).values([studied(3), studied(2)]);
  expect((await getRewards(as)).streak).toMatchObject({ current: 0, best: 2, freezes: 0 });
  const first = crypto.randomUUID();
  for (let time = 0; time < 2; time += 1) expect((await buyFreeze(first)).status).toBe(201);
  const bought = await getRewards(as);
  expect(bought.coins).toBe(500 - POWER_UP_PRICES.freeze);
  expect(bought.streak).toMatchObject({ current: 0, freezes: 1 });

  // As if it had been bought before the day was missed.
  await db.update(streakFreeze).set({ boughtOn: addDays(today(), -5) }).where(eq(streakFreeze.id, first));
  const { streak } = await getRewards(as);
  expect(streak).toMatchObject({ current: 2, best: 2, freezes: 0 });
  expect(streak.week.at(-2)).toEqual({ date: addDays(today(), -1), done: false, frozen: true });
  expect((await getRewards(as)).streak).toEqual(streak);

  for (let count = 0; count < MAX_FREEZES; count += 1) expect((await buyFreeze()).status).toBe(201);
  expect((await buyFreeze()).status).toBe(409);
  expect((await getRewards(as)).coins).toBe(500 - POWER_UP_PRICES.freeze * 3);
});

it("repairs a streak lost in the last days, and nothing else", async () => {
  const { as, id } = await join(ana, 600);
  const studied = (daysAgo: number) => ({ userId: id, date: addDays(today(), -daysAgo), xp: 20 });
  expect((await buyPowerUp(as, "repair")).status).toBe(409);
  await db.insert(studyDay).values([studied(4), studied(3), studied(0)]);
  expect((await getRewards(as)).streak).toMatchObject({ current: 1, lost: 2 });
  const purchase = crypto.randomUUID();
  for (let time = 0; time < 2; time += 1) expect((await buyPowerUp(as, "repair", purchase)).status).toBe(201);
  const { streak } = await getRewards(as);
  // The repaired days join the streak without counting themselves.
  expect(streak).toMatchObject({ current: 3, best: 3, freezes: 0, lost: 0 });
  expect(streak.week.filter(({ frozen }) => frozen)).toHaveLength(2);
  expect((await buyPowerUp(as, "repair")).status).toBe(409);
  expect((await db.select().from(wallet).where(eq(wallet.userId, id)))[0]?.coins).toBe(600 - POWER_UP_PRICES.repair + 25);

  expect(lostStreakOf(["2026-03-01", "2026-03-02"], [], "2026-03-03")).toBeNull();
  expect(lostStreakOf(["2026-03-01", "2026-03-02"], [], "2026-03-06")).toEqual({ days: 2, missed: ["2026-03-03", "2026-03-04", "2026-03-05"] });
  expect(lostStreakOf(["2026-03-01", "2026-03-02"], [], "2026-03-07")).toBeNull();
  expect(lostStreakOf(["2026-03-02"], [], "2026-03-04")).toBeNull();
});

it("works out which freezes to use", () => {
  const days = ["2026-03-01", "2026-03-02"];
  const freeze = (id: string, boughtOn: string, usedOn: string | null = null) => ({ id, boughtOn, usedOn });
  const two = [freeze("a", "2026-03-01"), freeze("b", "2026-03-02")];
  expect(coverMissedDays(days, two, "2026-03-03")).toEqual([]);
  expect(coverMissedDays(days, two, "2026-03-04")).toEqual([{ id: "a", usedOn: "2026-03-03" }]);
  expect(coverMissedDays(days, two, "2026-03-05")).toHaveLength(2);
  // Three missed days with two freezes: the streak is lost, so none is wasted.
  expect(coverMissedDays(days, two, "2026-03-06")).toEqual([]);
  expect(coverMissedDays(days, [freeze("a", "2026-03-04")], "2026-03-04")).toEqual([]);
  expect(coverMissedDays(days, [freeze("a", "2026-03-01", "2026-03-03"), freeze("b", "2026-03-04")], "2026-03-05")).toEqual([
    { id: "b", usedOn: "2026-03-04" },
  ]);
  expect(coverMissedDays([], two, "2026-03-05")).toEqual([]);
  expect(streakOf([...days, "2026-03-04"], ["2026-03-03"], "2026-03-04")).toEqual({ current: 3, best: 3 });
});

it("shows each visitor only what the student shares with them", async () => {
  const { as, id } = await join(ana, 75);
  await db.insert(studyDay).values([
    { userId: id, date: today(), xp: 120 },
    { userId: id, date: addDays(today(), -200), xp: 30 },
  ]);
  await db.insert(unlockedAchievement).values([{ userId: id, key: "first_quiz" }]);
  expect((await as("GET", "/api/profile-card?as=boss&timeZone=UTC")).status).toBe(400);

  const own = await getCard(as, "me");
  expect(own).toMatchObject({ name: "Test", look: PLAIN_LOOK, level: { xp: 150 }, coins: 75, subjects: [] });
  expect(own.streak).toEqual({ current: 1, best: 1, days: [{ date: today(), xp: 120 }] });
  expect(own.achievements?.unlocked.map(({ key }) => key)).toEqual(["first_quiz"]);
  expect(own.results).toMatchObject({ quizzesTaken: 0, averageScore: null });
  expect(await getCard(as, "friends")).toEqual({ ...own, coins: null });
  const hidden = { streak: null, achievements: null, subjects: null, results: null, battles: null, rivals: null, coins: null };
  expect(await getCard(as, "everyone")).toEqual({ ...own, ...hidden });

  expect(await json(as("GET", "/api/profile-privacy"))).toEqual(DEFAULT_PRIVACY);
  const privacy = { ...DEFAULT_PRIVACY, level: "me", coins: "everyone" };
  expect((await as("PUT", "/api/profile-privacy", { ...privacy, level: "nobody" })).status).toBe(400);
  expect((await as("PUT", "/api/profile-privacy", privacy)).status).toBe(200);
  expect(await getCard(as, "everyone")).toEqual({ ...own, ...hidden, level: null, coins: 75 });
  expect(await getCard(as, "me")).toEqual(own);

  const pin = async (...pins: string[]) => (await as("PUT", "/api/profile-pins", { pins })).status;
  expect(await pin("streak_30")).toBe(400);
  expect(await pin("first_quiz", "first_quiz")).toBe(400);
  expect(await pin("first_quiz")).toBe(200);
  expect((await getCard(as, "me")).achievements?.pins).toEqual(["first_quiz"]);
  // Pinning leaves the privacy choices alone.
  expect(await json(as("GET", "/api/profile-privacy"))).toEqual(privacy);
  const { as: asBen } = await join(ben, 0);
  expect((await getCard(asBen, "me")).achievements).toEqual({ pins: [], unlocked: [] });
});

it("ranks subjects only once there is enough to go on", () => {
  const topic = (id: string, subjectName: string) => ({ id, name: id, subjectName });
  const [algebra, geometry, cells] = [topic("algebra", "Math"), topic("geometry", "Math"), topic("cells", "Biology")];
  const answers = (of: typeof algebra, right: number, wrong: number) =>
    Array.from({ length: right + wrong }, (_, index) => ({
      topic: of,
      questionId: `${of.id}-${index}`,
      concept: "x",
      verdict: index < right ? ("correct" as const) : ("incorrect" as const),
    }));
  const recorded = [...answers(algebra, 3, 1), ...answers(geometry, 3, 0), ...answers(cells, 7, 0)];
  expect(measureSubjects([algebra, geometry, cells], recorded, [])).toEqual([]);
  const cards = [
    { topicId: "geometry", reviewed: 2, known: 2 },
    { topicId: "cells", reviewed: 6, known: 0 },
  ];
  expect(measureSubjects([algebra, geometry, cells], recorded, cards)).toEqual([
    { name: "Math", score: 88 },
    { name: "Biology", score: 70 },
  ]);
});

it("unlocks achievements for collecting, for coins earned however they are spent, and for XP", async () => {
  const { as, id } = await join(ana, 2000);
  await db.update(wallet).set({ earned: 9930 }).where(eq(wallet.userId, id));
  await db.insert(studyDay).values([{ userId: id, date: today(), xp: 2500 }]);
  const have = async () => {
    const { achievements, coins } = await getRewards(as);
    return { coins, keys: achievements.flatMap(({ key, unlockedAt }) => (unlockedAt ? [key] : [])) };
  };
  // Three achievements bring 75 coins, which is what the fourth one still needed.
  const before = await have();
  expect(before.keys.sort()).toEqual(["coins_1000", "coins_10000", "level_5", "xp_2500"]);
  expect(before.coins).toBe(2100);

  for (const { key } of banners.slice(1)) await as("POST", "/api/wardrobe/items", { item: key });
  expect((await have()).keys).toContain("items_1");
  expect((await have()).keys).not.toContain("all_banners");
  await as("POST", "/api/wardrobe/items", { item: "notebook" });
  const after = await have();
  expect(after.keys).toContain("all_banners");
  expect(after.keys).not.toContain("all_outfits");
  expect(after.coins).toBe(2100 + 50 - banners.reduce((sum, { price }) => sum + price, 0));
  expect((await have()).coins).toBe(after.coins);
});

it("lets Bud wear every outfit at once, each of them once and only when owned", async () => {
  const { as } = await join(ana, 5000);
  const all = outfits.map(({ key }) => key);
  const wear = (worn: string[]) => as("PUT", "/api/wardrobe/look", { ...PLAIN_LOOK, outfits: worn });
  for (const item of all.slice(1)) await as("POST", "/api/wardrobe/items", { item });
  expect((await getWardrobe(as)).look.outfits).toEqual(all.slice(1));
  expect((await wear(all)).status).toBe(400);
  await as("POST", "/api/wardrobe/items", { item: all[0] });
  expect((await wear(all)).status).toBe(200);
  expect((await getWardrobe(as)).look.outfits).toEqual(all);
  // Buying again doesn't put it on twice, and neither does asking for it twice.
  await as("POST", "/api/wardrobe/items", { item: all[0] });
  expect((await getWardrobe(as)).look.outfits).toEqual(all);
  await wear(["crown", "crown", "glasses"]);
  expect((await getWardrobe(as)).look.outfits).toEqual(["crown", "glasses"]);
});
