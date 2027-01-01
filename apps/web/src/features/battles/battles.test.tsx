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
const player = { look: PLAIN_LOOK, pictures: NO_PICTURES, points: 0, marks: [], answered: false };
const later = (seconds: number) => new Date(Date.now() + seconds * 1000).toISOString();
const battle = (changes: Partial<Battle> = {}): Battle => ({
  id,
  subject: "math",
  friend: false,
  rated: true,
  now: later(0),
  nextAt: later(4),
  me: { ...player, name: "Ana", mmr: 95 },
  opponent: { ...player, name: "Ben", mmr: 120 },
  question: null,
  answers: [],
  result: null,
  rematch: null,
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
  expect(rank.textContent).toContain("Explorer II");
  expect(rank.querySelectorAll("[data-gem]")).toHaveLength(2);
  expect(screen.getAllByText("Ana").length).toBeGreaterThan(0);
  expect(screen.getByText("Opponent")).toBeTruthy();
  expect(rank.textContent).toContain("27 MMR to Explorer III");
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
  const search = vi.spyOn(api, "searchBattle").mockResolvedValue({ battleId: null, code: "ABC234", declined: false });
  const leave = vi.spyOn(api, "leaveBattleSearch").mockResolvedValue({ battleId: null });
  vi.spyOn(api, "getBattle").mockResolvedValue(battle());
  const router = open("/battles");
  await screen.findByRole("region", { name: "Your rank" });
  await user.click(screen.getByRole("button", { name: "Battle a friend" }));
  const window = within(await screen.findByRole("dialog", { name: "Battle a friend" }));
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Find an opponent" }).disabled).toBe(true);
  await user.click(window.getByRole("radio", { name: "History" }));
  await user.click(window.getByRole("button", { name: "Get a code" }));
  expect(await screen.findByText("ABC234")).toBeTruthy();
  expect(search.mock.calls[0]?.[0]).toMatchObject({ subject: "history", friend: true });
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  expect(await window.findByRole("button", { name: "Get a code" })).toBeTruthy();
  expect(leave).toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Close battle a friend" }));

  await user.click(screen.getByRole("radio", { name: "Science" }));
  await user.click(screen.getByRole("button", { name: "Find an opponent" }));
  expect(await screen.findByText("Searching…")).toBeTruthy();
  expect(search.mock.lastCall?.[0]).toMatchObject({ subject: "science", friend: false });
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Battle a friend" }).disabled).toBe(true);
  await user.click(screen.getByRole("button", { name: "Cancel the search" }));
  await user.click(await screen.findByRole("button", { name: "Find an opponent" }));
  search.mockResolvedValue({ battleId: id, code: null, declined: false });
  await waitFor(() => expect(router.state.location.pathname).toBe(`/battles/${id}`), { timeout: 4000 });
  expect(await screen.findByText("Get ready")).toBeTruthy();
});

it("keeps the code while waiting, even when React mounts twice, and leaves with the page", async () => {
  const user = userEvent.setup();
  vi.spyOn(api, "searchBattle").mockResolvedValue({ battleId: null, code: "ABC234", declined: false });
  const leave = vi.spyOn(api, "leaveBattleSearch").mockResolvedValue({ battleId: null });
  const router = open("/battles", true);
  const friend = await screen.findByRole<HTMLButtonElement>("button", { name: "Battle a friend" });
  await waitFor(() => expect(friend.disabled).toBe(false));
  await user.click(friend);
  await user.click(await screen.findByRole("button", { name: "Get a code" }));
  expect(await screen.findByText("ABC234")).toBeTruthy();
  expect(leave).not.toHaveBeenCalled();
  await router.navigate({ to: "/settings" });
  await waitFor(() => expect(leave).toHaveBeenCalledTimes(1));
});

it("joins with the code from a link, and says why it can't", async () => {
  const user = userEvent.setup();
  const join = vi.spyOn(api, "joinBattle").mockRejectedValueOnce(new ApiError(404, "not_found", "That code isn't open.")).mockResolvedValue({ battleId: id });
  vi.spyOn(api, "getBattle").mockResolvedValue(battle());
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

it("asks both the same question, waits for the other, and ends with the new rank", async () => {
  const user = userEvent.setup();
  const question = { position: 0, prompt: "What is 2 + 2?", options: ["3", "4"], closesAt: later(20), response: null };
  const answered = { prompt: question.prompt, options: question.options, response: "3", correctAnswer: "4", correct: false, explanation: "Two and two make four.", points: 0 };
  let current = battle({ nextAt: later(0.3) });
  vi.spyOn(api, "getBattle").mockImplementation(async () => ({ ...current, now: later(0) }));
  const answer = vi
    .spyOn(api, "answerBattle")
    .mockImplementation(async () => (current = battle({ nextAt: null, question: { ...question, response: "3" }, me: { ...battle().me, answered: true } })));
  const giveUp = vi
    .spyOn(api, "giveUpBattle")
    .mockImplementation(async () => (current = battle({ nextAt: null, answers: [answered], result: { outcome: "win", mmrChange: 11, cutShort: true } })));
  open(`/battles/${id}`);
  expect(await screen.findByText("Get ready")).toBeTruthy();
  current = battle({ nextAt: null, question });
  const heading = await screen.findByRole("heading", { name: "What is 2 + 2?" });
  expect(document.activeElement).toBe(heading);
  await user.click(screen.getByRole("button", { name: "3" }));
  expect(answer).toHaveBeenCalledWith(id, { position: 0, response: "3" });
  // Nothing about the right answer, and no way on, until the other has answered.
  expect(await screen.findByText("Answer sent. Waiting for Ben…")).toBeTruthy();
  expect(screen.getByText("Answered")).toBeTruthy();
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "4" }).disabled).toBe(true);
  expect(screen.queryByText("Not quite")).toBeNull();

  current = battle({ nextAt: later(3), answers: [answered], me: { ...battle().me, marks: [false] } });
  expect(await screen.findByText("Not quite", {}, { timeout: 2000 })).toBeTruthy();
  expect(screen.getByText("Two and two make four.")).toBeTruthy();
  expect(screen.getByText(/^Next question in [1-3]$/)).toBeTruthy();
  expect(screen.getByLabelText("Right answer").parentElement?.textContent).toBe("4");

  await user.click(screen.getByRole("button", { name: "Give up" }));
  expect(giveUp).not.toHaveBeenCalled();
  await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Give up" }));
  expect(await screen.findByRole("heading", { name: "Victory" })).toBeTruthy();
  expect(screen.getByText("Rank up: Apprentice I")).toBeTruthy();
  expect(screen.getByText(/^\+11 MMR/).textContent).toContain("now 106");
});

it("challenges a friend without leaving the page, and hears when they can't", async () => {
  const user = userEvent.setup();
  const card = { name: "Ben", username: "ben", joinedAt: later(0), look: { ...PLAIN_LOOK, banner: "sunset" as const }, pictures: NO_PICTURES, level: null, streak: null, achievements: null, subjects: null, results: null, coins: null, rivals: null };
  const getPerson = vi.spyOn(api, "getPerson").mockResolvedValue({ relation: "friends", canAsk: true, card: { ...card, battles: { ...overview.record, mmr: 120 } } });
  const search = vi.spyOn(api, "searchBattle").mockResolvedValue({ battleId: null, code: "ABC234", declined: false });
  vi.spyOn(api, "leaveBattleSearch").mockResolvedValue({ battleId: null });
  const router = open("/people/ben");
  await user.click(await screen.findByRole("button", { name: "Battle Ben" }));
  const window = within(await screen.findByRole("dialog", { name: "Challenge" }));
  // Both players, and nothing about codes.
  expect((await window.findByText(/· 120$/)).textContent).toContain(ranks[1]?.name);
  expect(window.getByText(/· 240$/)).toBeTruthy();
  expect(window.queryByText(/code/i)).toBeNull();
  await user.click(window.getByRole("radio", { name: "History" }));
  await user.click(window.getByRole("button", { name: "Challenge Ben" }));
  expect(await window.findByText("Waiting for Ben…")).toBeTruthy();
  expect(window.queryByText("ABC234")).toBeNull();
  expect(search.mock.lastCall?.[0]).toMatchObject({ friend: true, challenge: "ben", subject: "history" });
  search.mockResolvedValue({ battleId: null, code: "ABC234", declined: true });
  expect(await window.findByText("Ben can't battle right now", {}, { timeout: 4000 })).toBeTruthy();
  await user.click(window.getByRole("button", { name: "Back" }));
  expect(await window.findByRole("button", { name: "Challenge Ben" })).toBeTruthy();
  expect(router.state.location.pathname).toBe("/people/ben");

  // The battle opens on a page of its own, and the window doesn't come back afterwards.
  vi.spyOn(api, "getBattle").mockResolvedValue(battle());
  search.mockResolvedValue({ battleId: id, code: null, declined: false });
  await user.click(window.getByRole("button", { name: "Challenge Ben" }));
  await waitFor(() => expect(router.state.location.pathname).toBe(`/battles/${id}`));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await router.navigate({ to: "/people/$username", params: { username: "ben" } });
  expect(await screen.findByRole("button", { name: "Battle Ben" })).toBeTruthy();
  expect(screen.queryByRole("dialog")).toBeNull();
  cleanup();

  getPerson.mockResolvedValue({ relation: "friends", canAsk: true, card: { ...card, battles: null } });
  open("/people/ben");
  await user.click(await screen.findByRole("button", { name: "Battle Ben" }));
  expect(await screen.findByText("Rank hidden")).toBeTruthy();
  cleanup();
  vi.mocked(api.getBattles).mockResolvedValue({ ...overview, activeId: id });
  open("/people/ben");
  await user.click(await screen.findByRole("button", { name: "Battle Ben" }));
  expect(await screen.findByRole("link", { name: "Go back to it" })).toBeTruthy();
});

it("offers every friend and a code when nobody was chosen yet", async () => {
  const user = userEvent.setup();
  const ben = { username: "ben", name: "Ben", border: null, avatar: null, banner: null, bannerPicture: null };
  vi.spyOn(api, "getFriends").mockResolvedValue({ username: "ana", listed: true, showOnline: true, takesRequests: true, showSeen: true, friends: [{ ...ben, online: false }], received: [], sent: [], blocked: [] });
  const search = vi.spyOn(api, "searchBattle").mockResolvedValue({ battleId: null, code: "ABC234", declined: false });
  vi.spyOn(api, "leaveBattleSearch").mockResolvedValue({ battleId: null });
  open("/battles");
  await user.click(await screen.findByRole("button", { name: "Battle a friend" }));
  const window = within(await screen.findByRole("dialog", { name: "Battle a friend" }));
  expect(window.getByRole("button", { name: "Get a code" })).toBeTruthy();
  await user.click(await window.findByRole("button", { name: "Challenge Ben" }));
  expect(await window.findByText("Waiting for Ben…")).toBeTruthy();
  expect(search.mock.lastCall?.[0]).toMatchObject({ challenge: "ben" });
});

it("shows a friend's challenge on any page, and joins or declines it", async () => {
  const user = userEvent.setup();
  const challenge = { code: "ABC234", subject: "history" as const, from: { username: "ben", name: "Ben", border: null, avatar: null, banner: null, bannerPicture: null } };
  const list = vi.spyOn(api, "listChallenges").mockResolvedValue([challenge]);
  const decline = vi.spyOn(api, "declineChallenge").mockImplementation(async () => {
    list.mockResolvedValue([]);
    return null;
  });
  const join = vi.spyOn(api, "joinBattle").mockResolvedValue({ battleId: id });
  vi.spyOn(api, "getBattle").mockResolvedValue(battle());
  open("/progress");
  expect((await screen.findByText(/wants to battle/)).textContent).toContain("Ben wants");
  await user.click(screen.getByRole("button", { name: "Not now" }));
  await waitFor(() => expect(screen.queryByText(/wants to battle/)).toBeNull());
  expect(decline).toHaveBeenCalledWith("ABC234");
  cleanup();

  list.mockResolvedValue([challenge]);
  const router = open("/progress");
  await user.click(await screen.findByRole("button", { name: "Accept" }));
  await waitFor(() => expect(router.state.location.pathname).toBe(`/battles/${id}`));
  expect(join.mock.lastCall?.[0]).toMatchObject({ code: "ABC234" });
  // A battle isn't interrupted.
  expect(screen.queryByText(/wants to battle/)).toBeNull();
});

it("asks a friend for a rematch, and shows theirs once the battle is over", async () => {
  const user = userEvent.setup();
  const over = { nextAt: null, friend: true, result: { outcome: "win" as const, mmrChange: 5, cutShort: false } };
  const get = vi.spyOn(api, "getBattle").mockResolvedValue(battle({ ...over, rematch: "ben" }));
  const card = { name: "Ben", username: "ben", joinedAt: later(0), look: PLAIN_LOOK, pictures: NO_PICTURES, level: null, streak: null, achievements: null, subjects: null, results: null, coins: null, battles: null, rivals: [{ username: "ana", name: "Ana", border: null, avatar: null, banner: null, bannerPicture: null, wins: 2, losses: 3, draws: 0, isMe: true }] };
  vi.spyOn(api, "getPerson").mockResolvedValue({ relation: "friends", canAsk: true, card });
  const search = vi.spyOn(api, "searchBattle").mockResolvedValue({ battleId: null, code: "ABC234", declined: false });
  vi.spyOn(api, "leaveBattleSearch").mockResolvedValue({ battleId: null });
  open(`/battles/${id}`);
  await user.click(await screen.findByRole("button", { name: "Rematch Ben" }));
  expect(await screen.findByText("So far: you won 3, Ben won 2")).toBeTruthy();
  // The same subject, without choosing again.
  expect(await screen.findByText("Waiting for Ben…")).toBeTruthy();
  expect(search.mock.lastCall?.[0]).toMatchObject({ challenge: "ben", subject: "math" });
  cleanup();

  const from = { username: "ben", name: "Ben", border: null, avatar: null, banner: null, bannerPicture: null };
  vi.spyOn(api, "listChallenges").mockResolvedValue([{ code: "ABC234", subject: "math", from }]);
  get.mockResolvedValue(battle(over));
  open(`/battles/${id}`);
  expect(await screen.findByText(/wants to battle/)).toBeTruthy();
  // Not friends, so there is nobody to ask.
  expect(screen.queryByRole("button", { name: /^Rematch/ })).toBeNull();
});
