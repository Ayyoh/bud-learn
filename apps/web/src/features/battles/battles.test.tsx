import { type Battle, type BattleOverview, NO_PICTURES, PLAIN_LOOK, ranks } from "@budlearn/contracts";
import { ApiError } from "@budlearn/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { routeTree } from "@/routeTree.gen";
import { signed } from "./labels";

const id = "0b0e7a52-3c0c-4c55-9a0e-6d1f7f7f0001";
const player = { look: PLAIN_LOOK, pictures: NO_PICTURES, points: 0, marks: [] };
const later = (seconds: number) => new Date(Date.now() + seconds * 1000).toISOString();
const battle = (changes: Partial<Battle> = {}): Battle => ({
  id,
  subject: "math",
  friend: false,
  rated: true,
  now: later(0),
  startsAt: later(-1),
  endsAt: later(240),
  me: { ...player, name: "Ana", mmr: 95 },
  opponent: { ...player, name: "Ben", mmr: 120 },
  question: null,
  answers: [],
  result: null,
  ...changes,
});
const overview: BattleOverview = {
  record: { mmr: 240, best: 260, wins: 3, losses: 1, draws: 0 },
  activeId: null,
  recent: [
    {
      id,
      subject: "science",
      friend: true,
      rated: false,
      outcome: "loss",
      points: 200,
      mmrChange: 0,
      opponent: { name: "Cy", points: 300 },
      finishedAt: later(-60),
    },
  ],
};

beforeEach(() => {
  vi.stubGlobal("scrollTo", vi.fn());
  vi.spyOn(api, "getCurrentUser").mockResolvedValue({ id: "1", name: "Ana", email: "a@b.c", createdAt: later(0) });
  vi.spyOn(api, "listReminders").mockResolvedValue([]);
  vi.spyOn(api, "listDrawings").mockResolvedValue([]);
  vi.spyOn(api, "getRewards").mockRejectedValue(new Error("offline"));
  vi.spyOn(api, "getBattles").mockResolvedValue(overview);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function open(path: string, strict = false) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createRouter({ routeTree, context: { queryClient }, history: createMemoryHistory({ initialEntries: [path] }) });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
    { reactStrictMode: strict },
  );
  return router;
}

it("shows the rank, every rank there is, and past battles", async () => {
  open("/battles");
  const rank = await screen.findByRole("region", { name: "Your rank" });
  expect(rank.textContent).toContain("Explorer");
  expect(rank.textContent).toContain("60 MMR to Thinker");
  expect(rank.textContent).toContain("75%");
  const list = screen.getByRole("heading", { name: "Ranks" }).closest("section") as HTMLElement;
  expect(within(list).getAllByRole("listitem")).toHaveLength(ranks.length);
  expect(new Set([...list.querySelectorAll("[data-rank]")].map((emblem) => emblem.innerHTML)).size).toBe(ranks.length);
  expect(list.querySelector('[aria-current="true"]')?.textContent).toContain("Explorer");
  expect(screen.getByRole("link", { name: /Defeat against Cy/ }).textContent).toContain("For fun");
  expect([12, -8, 0].map(signed)).toEqual(["+12", "−8", "±0"]);
});

it("waits for an opponent and opens the battle, or stops looking", async () => {
  const user = userEvent.setup();
  const search = vi.spyOn(api, "searchBattle").mockResolvedValue({ battleId: null, code: "ABC234" });
  const leave = vi.spyOn(api, "leaveBattleSearch").mockResolvedValue({ battleId: null });
  vi.spyOn(api, "getBattle").mockResolvedValue(battle({ startsAt: later(4) }));
  const router = open("/battles");
  await user.click(await screen.findByRole("radio", { name: "History" }));
  await user.click(screen.getByRole("button", { name: "Battle a friend" }));
  expect(await screen.findByText("ABC234")).toBeTruthy();
  expect(search.mock.calls[0]?.[0]).toMatchObject({ subject: "history", friend: true });
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  await user.click(await screen.findByRole("button", { name: "Find an opponent" }));
  expect(leave).toHaveBeenCalled();
  expect(await screen.findByText("Looking for an opponent…")).toBeTruthy();
  search.mockResolvedValue({ battleId: id, code: null });
  await waitFor(() => expect(router.state.location.pathname).toBe(`/battles/${id}`), { timeout: 4000 });
  expect(await screen.findByText("Get ready")).toBeTruthy();
});

it("keeps the code while waiting, even when React mounts twice, and leaves with the page", async () => {
  const user = userEvent.setup();
  vi.spyOn(api, "searchBattle").mockResolvedValue({ battleId: null, code: "ABC234" });
  const leave = vi.spyOn(api, "leaveBattleSearch").mockResolvedValue({ battleId: null });
  const router = open("/battles", true);
  await user.click(await screen.findByRole("button", { name: "Battle a friend" }));
  expect(await screen.findByText("ABC234")).toBeTruthy();
  expect(leave).not.toHaveBeenCalled();
  await router.navigate({ to: "/settings" });
  await waitFor(() => expect(leave).toHaveBeenCalledTimes(1));
});

it("joins with the code from a link, and says why it can't", async () => {
  const user = userEvent.setup();
  const join = vi.spyOn(api, "joinBattle").mockRejectedValueOnce(new ApiError(404, "not_found", "That code isn't open.")).mockResolvedValue({ battleId: id });
  vi.spyOn(api, "getBattle").mockResolvedValue(battle({ startsAt: later(4) }));
  const router = open("/battles?code=xyz789");
  const input = await screen.findByLabelText("Got a code from a friend?");
  await user.click(screen.getByRole("button", { name: "Join" }));
  expect(await screen.findByText("That code isn't open.")).toBeTruthy();
  expect(join.mock.calls[0]?.[0].code).toBe("XYZ789");
  await user.clear(input);
  await user.type(input, "abc");
  await user.click(screen.getByRole("button", { name: "Join" }));
  expect(await screen.findByText("A battle code has 6 letters and numbers.")).toBeTruthy();
  expect(join).toHaveBeenCalledTimes(1);
  await user.type(input, "234");
  await user.click(screen.getByRole("button", { name: "Join" }));
  await waitFor(() => expect(router.state.location.pathname).toBe(`/battles/${id}`));
});

it("asks a question, teaches from the answer, and ends with the new rank", async () => {
  const user = userEvent.setup();
  const question = { position: 0, prompt: "What is 2 + 2?", options: ["3", "4"], closesAt: later(20) };
  const answered = { prompt: question.prompt, options: question.options, response: "3", correctAnswer: "4", correct: false, explanation: "Two and two make four.", points: 0 };
  let current = battle();
  vi.spyOn(api, "getBattle").mockImplementation(async () => ({ ...current, now: later(0) }));
  const next = vi.spyOn(api, "nextBattleQuestion").mockImplementation(async () => (current = battle({ question })));
  const answer = vi.spyOn(api, "answerBattle").mockImplementation(async () => (current = battle({ answers: [answered], me: { ...battle().me, marks: [false] } })));
  const giveUp = vi.spyOn(api, "giveUpBattle").mockImplementation(
    async () => (current = battle({ answers: [answered], result: { outcome: "win", mmrChange: 11, cutShort: true } })),
  );
  open(`/battles/${id}`);
  const heading = await screen.findByRole("heading", { name: "What is 2 + 2?" });
  expect(document.activeElement).toBe(heading);
  expect(next).toHaveBeenCalledTimes(1);
  await user.click(screen.getByRole("button", { name: "3" }));
  expect(await screen.findByText("Not quite")).toBeTruthy();
  expect(answer).toHaveBeenCalledWith(id, { position: 0, response: "3" });
  expect(screen.getByText("Two and two make four.")).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Next question" }));

  await user.click(screen.getByRole("button", { name: "Give up" }));
  expect(giveUp).not.toHaveBeenCalled();
  await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Give up" }));
  expect(await screen.findByRole("heading", { name: "Victory" })).toBeTruthy();
  expect(screen.getByText("Rank up: Apprentice")).toBeTruthy();
  expect(screen.getByText(/^\+11 MMR/).textContent).toContain("now 106");
});
