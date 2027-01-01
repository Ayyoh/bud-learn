import { achievements, PLAIN_LOOK, type Rewards } from "@budlearn/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { routeTree } from "@/routeTree.gen";
import { budState } from "./bud-state";
import { gainsBetween } from "./gains";
import { celebrate } from "./celebrate";
import { BudHug, Celebrations, PageBud, useCollectRewards } from "./index";
import { rewardsQuery } from "./queries";

const rewards = (extra: Partial<Rewards> = {}, done = false): Rewards => ({
  xp: 90,
  coins: 25,
  todayXp: 10,
  streak: {
    current: done ? 3 : 2,
    best: 4,
    freezes: 0,
    lost: 0,
    week: Array.from({ length: 7 }, (_, index) => ({ date: `2026-03-0${index + 1}`, done: index === 6 ? done : index > 3, frozen: false })),
  },
  boosts: { xpUntil: null, quests: false },
  quests: [
    { metric: "quizzes", target: 1, progress: done ? 1 : 0 },
    { metric: "cards", target: 10, progress: 4 },
    { metric: "xp", target: 40, progress: 10 },
  ],
  achievements: achievements.map(({ key, target }) => ({
    key,
    progress: key === "first_quiz" && done ? target : 0,
    unlockedAt: key === "first_quiz" && done ? "2026-03-07T10:00:00.000Z" : null,
  })),
  ...extra,
});
const before = rewards();
const after = rewards({ xp: 120, coins: 110, todayXp: 40 }, true);

beforeEach(() => {
  vi.stubGlobal("scrollTo", vi.fn());
  vi.spyOn(api, "getWardrobe").mockResolvedValue({ owned: [], look: PLAIN_LOOK });
});
afterEach(() => {
  vi.useRealTimers();
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("finds what is new, and treats yesterday's quests and goal as unfinished", () => {
  expect(gainsBetween(before, after)).toEqual({
    xp: 30,
    coins: 85,
    highlights: [
      { kind: "level", text: "You reached level 2!" },
      { kind: "streak", text: "3-day streak!" },
      { kind: "achievement", text: "Achievement: First steps" },
      { kind: "quest", text: "Quest done: Finish a quiz" },
    ],
  });
  expect(gainsBetween(after, after)).toEqual({ xp: 0, coins: 0, highlights: [] });
  const nextDay = rewards({ xp: 140, streak: { ...after.streak, current: 4, week: [{ date: "2026-03-08", done: true, frozen: false }] } }, true);
  expect(gainsBetween(after, nextDay).highlights.map(({ kind }) => kind)).toEqual(["streak", "quest"]);
});

it("celebrates once when work is saved twice in a row, and says nothing about a single card", async () => {
  const load = vi.spyOn(api, "getRewards").mockResolvedValue(rewards({ xp: 92 }));
  const queryClient = new QueryClient();
  queryClient.setQueryData(rewardsQuery.queryKey, before);
  let collect: ReturnType<typeof useCollectRewards> = async () => {};
  function Page() {
    collect = useCollectRewards();
    return <Celebrations />;
  }
  render(
    <QueryClientProvider client={queryClient}>
      <Page />
    </QueryClientProvider>,
  );
  await act(async () => collect({ quiet: true }));
  await waitFor(() => expect(queryClient.getQueryData(rewardsQuery.queryKey)?.xp).toBe(92));
  expect(screen.getByRole("status").textContent).toBe("");

  load.mockResolvedValue(after);
  await act(async () => {
    collect();
    collect();
  });
  await waitFor(() => expect(load).toHaveBeenCalledTimes(3));
  expect(await screen.findAllByText("You reached level 2!")).toHaveLength(1);
  expect(screen.getByRole("status").textContent).toContain("+28 XP");
  await userEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(screen.queryByText("You reached level 2!")).toBeNull();

  // Failing to load them never gets in the way of studying, or of the next time.
  load.mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ ...after, xp: 130 });
  await act(async () => {
    collect();
    collect();
  });
  await waitFor(() => expect(queryClient.getQueryData(rewardsQuery.queryKey)?.xp).toBe(130));
});

it("shows rewards in the sidebar and on their page", async () => {
  vi.spyOn(api, "getRewards").mockResolvedValue(after);
  vi.spyOn(api, "getCurrentUser").mockResolvedValue({ id: "1", name: "Ana", email: "a@b.c", createdAt: "2026-01-01T00:00:00.000Z" });
  vi.spyOn(api, "listConversations").mockResolvedValue([]);
  vi.spyOn(api, "listReminders").mockResolvedValue([]);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createRouter({ routeTree, context: { queryClient }, history: createMemoryHistory({ initialEntries: ["/rewards"] }) });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  );
  const summary = await screen.findByRole("link", { name: "Rewards: 3-day streak, level 2, 110 coins" });
  expect(summary.getAttribute("href")).toBe("/rewards");
  expect(await screen.findByText("180 XP to level 3")).toBeTruthy();
  expect(screen.getByText("Today is done. See you tomorrow!")).toBeTruthy();
  const cards = screen.getByRole("link", { name: /Review 10 flashcards/ });
  expect(cards.getAttribute("href")).toBe("/flashcards");
  expect(cards.textContent).toContain("4 of 10");
  const tile = screen.getByRole("heading", { name: "First steps" }).closest("li");
  expect(within(tile as HTMLElement).getByText(/^Unlocked/)).toBeTruthy();
});

it("shows ten achievements with an arrow to the page with all of them", async () => {
  vi.spyOn(api, "getCurrentUser").mockResolvedValue({ id: "1", name: "Ana", email: "a@b.c", createdAt: "2026-01-01T00:00:00.000Z" });
  vi.spyOn(api, "listReminders").mockResolvedValue([]);
  vi.spyOn(api, "listDrawings").mockResolvedValue([]);
  vi.spyOn(api, "getRewards").mockResolvedValue(after);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createRouter({ routeTree, context: { queryClient }, history: createMemoryHistory({ initialEntries: ["/rewards"] }) });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  const shown = async () => within(await screen.findByRole("list", { name: "Achievements" })).getAllByRole("listitem").length;
  expect(await shown()).toBe(10);
  await userEvent.click(screen.getByRole("link", { name: `See all ${achievements.length}` }));
  await screen.findByRole("heading", { level: 1, name: "Achievements" });
  expect(router.state.location.pathname).toBe("/achievements");
  expect(await shown()).toBe(achievements.length);
  expect(screen.getByText(new RegExp(`^1 of ${achievements.length} unlocked`))).toBeTruthy();
});

it("gives Bud a mood that fits how studying is going", () => {
  const week = (...last: ("done" | "frozen" | "missed")[]) =>
    last.map((day, index) => ({ date: `2026-03-0${index + 1}`, done: day === "done", frozen: day === "frozen" }));
  const state = (current: number, days: Rewards["streak"]["week"], extra: Partial<Rewards> = {}) =>
    budState(rewards({ todayXp: 0, streak: { current, best: 4, week: days, freezes: 0, lost: 0 }, ...extra }));
  expect(state(0, week("missed", "missed", "missed"), { xp: 0 }).mood).toBe("awake");
  expect(state(0, week("done", "missed", "missed", "missed")).mood).toBe("sleepy");
  // Having begun already, Bud is awake again.
  const begun = state(0, week("missed", "missed", "missed"), { todayXp: 8 });
  expect(begun.mood).toBe("awake");
  expect(begun.message).toContain("12 XP");
  expect(state(2, week("done", "frozen", "missed")).message).toContain("A freeze saved your streak yesterday.");
  expect(state(3, week("done", "done", "done"), { todayXp: 20 }).mood).toBe("happy");
});

it("keeps a title readable while Bud hugs it, and stands by other titles", async () => {
  vi.spyOn(api, "getRewards").mockResolvedValue(before);
  const { container } = render(
    <QueryClientProvider client={new QueryClient()}>
      <h1>
        <BudHug>What are you learning?</BudHug>
      </h1>
      <h2>
        Quizzes
        <PageBud holding="pencil" />
      </h2>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(container.querySelectorAll("svg")).toHaveLength(3));
  expect(screen.getByRole("heading", { level: 1, name: "What are you learning?" })).toBeTruthy();
  expect(screen.getByRole("heading", { level: 2, name: "Quizzes" })).toBeTruthy();
  act(() => celebrate({ xp: 10, coins: 0, highlights: [] }));
  expect(container.querySelectorAll('[data-mood="cheering"]')).toHaveLength(2);
});
