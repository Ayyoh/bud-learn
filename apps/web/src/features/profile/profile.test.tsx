import { DEFAULT_PRIVACY, NO_PICTURES, type ProfileCard, type Statistics } from "@budlearn/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/features/theme";
import { api } from "@/lib/api";
import { localToday } from "@/lib/days";
import { routeTree } from "@/routeTree.gen";
import { pick } from "@/lib/testing";

const own: ProfileCard = {
  name: "Ana Reyes",
  username: "ana_reyes",
  joinedAt: "2026-01-01T00:00:00.000Z",
  look: { border: "gold", banner: "night", outfits: ["crown"] },
  pictures: NO_PICTURES,
  level: { xp: 350 },
  streak: { current: 3, best: 9, days: [{ date: localToday(), xp: 45 }] },
  achievements: {
    pins: [],
    unlocked: [
      { key: "first_quiz", unlockedAt: "2026-02-01T00:00:00.000Z" },
      { key: "streak_3", unlockedAt: "2026-02-03T00:00:00.000Z" },
    ],
  },
  subjects: [{ name: "Biology", score: 91 }],
  results: { quizzesTaken: 12, averageScore: 84, bestScore: 100, cardsReviewed: 40, rememberedPercent: 75, cardsKnown: 30 },
  battles: { mmr: 240, best: 260, wins: 9, losses: 4, draws: 0 },
  coins: 65, rivals: null,
};
const stranger: ProfileCard = { ...own, streak: null, achievements: null, subjects: null, results: null, battles: null, coins: null, rivals: null };
const statistics: Statistics = {
  subjects: [],
  quizzes: { count: 4, attemptCount: 12, averageScore: 84, bestScore: 100, recent: [] },
  flashcards: { deckCount: 2, cardCount: 40, reviewCount: 40, rememberedPercent: 75, knownCount: 30 },
  documentCount: 7,
  conversationCount: 3,
};

beforeEach(() => {
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.spyOn(api, "getCurrentUser").mockResolvedValue({ id: "1", name: "Ana Reyes", email: "a@b.c", createdAt: own.joinedAt });
  vi.spyOn(api, "listConversations").mockResolvedValue([]);
  vi.spyOn(api, "listReminders").mockResolvedValue([]);
  vi.spyOn(api, "getRewards").mockRejectedValue(new Error("not needed"));
  vi.spyOn(api, "getWardrobe").mockResolvedValue({ owned: ["gold"], look: own.look });
  vi.spyOn(api, "getStatistics").mockResolvedValue(statistics);
  vi.spyOn(api, "getPrivacy").mockResolvedValue(DEFAULT_PRIVACY);
  vi.spyOn(api, "getProfile").mockResolvedValue({ level: null, about: "" });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function open(path: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createRouter({ routeTree, context: { queryClient }, history: createMemoryHistory({ initialEntries: [path] }) });
  render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <RouterProvider router={router as never} />
      </ThemeProvider>
    </QueryClientProvider>,
  );
  return router;
}

it("shows the profile, pins achievements, and shows it as someone else sees it", async () => {
  const user = userEvent.setup();
  let card = own;
  vi.spyOn(api, "getProfileCard").mockImplementation(async (viewer) => (viewer === "everyone" ? stranger : card));
  const savePins = vi.spyOn(api, "savePins").mockImplementation(async (pins) => {
    card = { ...own, achievements: { pins, unlocked: own.achievements?.unlocked ?? [] } };
    return { pins };
  });
  open("/achievements?window=profile");
  const highlights = await screen.findByLabelText("Highlights");
  expect(highlights.textContent).toContain("Biology");
  expect(highlights.textContent).toContain("9 days");
  expect(screen.getByText("Explorer II").parentElement?.textContent).toBe("Explorer II 240 MMR");
  expect(screen.getByText("50 of 300 XP")).toBeTruthy();
  expect(await screen.findByRole("heading", { name: "Your library" })).toBeTruthy();
  const calendar = screen.getByRole("group", { name: /Days studied/ });
  fireEvent.keyDown(calendar, { key: "ArrowLeft" });
  expect(screen.getByText("45 XP")).toBeTruthy();
  fireEvent.keyDown(calendar, { key: "ArrowUp" });
  expect(screen.getByText("No study")).toBeTruthy();

  await user.click(screen.getByRole("button", { name: "Choose" }));
  await user.click(screen.getByRole("checkbox", { name: /First steps/ }));
  await user.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(screen.queryByRole("checkbox")).toBeNull());
  expect(savePins).toHaveBeenCalledWith(["first_quiz"]);
  const section = screen.getByRole("heading", { name: "Achievements" }).closest("section") as HTMLElement;
  expect(within(section).getAllByRole("listitem")).toHaveLength(1);

  expect(screen.getAllByRole("button", { name: /^Change (banner|profile picture)$/ })).toHaveLength(2);
  await user.click(screen.getByRole("link", { name: "Anyone else" }));
  await waitFor(() => expect(screen.queryByRole("heading", { name: "Achievements" })).toBeNull());
  expect(screen.getByLabelText("Highlights").textContent).toBe("Total XP350");
  expect(screen.queryByText("Explorer II")).toBeNull();
  for (const name of ["Activity", "Strongest subjects", "Quizzes and flashcards", "Your library"]) {
    expect(screen.queryByRole("heading", { name })).toBeNull();
  }
  expect(screen.queryByRole("button", { name: /^Change (banner|profile picture)$/ })).toBeNull();
  expect(screen.getByRole("link", { name: "Change who sees what" }).getAttribute("href")).toBe("/achievements?window=settings#privacy");
  await user.click(screen.getByRole("link", { name: "Change who sees what" }));
  expect(await screen.findByRole("dialog", { name: "Settings" })).toBeTruthy();
  expect(screen.queryByRole("dialog", { name: "Profile" })).toBeNull();
  // Straight to the section it is about.
  expect(screen.getByRole("button", { name: "Privacy", current: true })).toBeTruthy();
});

it("opens the profile and settings over the page the student is on", async () => {
  const user = userEvent.setup();
  vi.spyOn(api, "getProfileCard").mockResolvedValue(own);
  const router = open("/achievements");
  const at = () => router.state.location.href;
  const choose = async (name: string) => {
    await user.click((await screen.findAllByRole("button", { name: /Ana Reyes/ }))[0] as HTMLElement);
    await user.click(await screen.findByRole("menuitem", { name }));
  };
  await choose("Profile");
  const profile = within(await screen.findByRole("dialog", { name: "Profile" }));
  expect(await profile.findByRole("heading", { level: 1, name: "Ana Reyes" })).toBeTruthy();
  expect(at()).toBe("/achievements?window=profile");
  await user.click(profile.getByRole("button", { name: "Change banner" }));
  await user.click(await screen.findByRole("button", { name: "Close banner picture" }));
  expect(at()).toBe("/achievements?window=profile");
  await user.click(await screen.findByRole("button", { name: "Close profile" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(at()).toBe("/achievements");
  await choose("Settings");
  expect(await screen.findByRole("dialog", { name: "Settings" })).toBeTruthy();
  expect(at()).toBe("/achievements?window=settings");
  expect(screen.getByRole("button", { name: "Profile", current: true })).toBeTruthy();
  // Everything is on one page, and choosing a section slides to it.
  for (const name of ["Profile", "How you learn", "Who can see your profile", "Theme", "Sign out"]) {
    expect(screen.getByRole("region", { name })).toBeTruthy();
  }
  const slide = vi.spyOn(Element.prototype, "scrollTo");
  await user.click(screen.getByRole("button", { name: "Theme" }));
  expect(slide).toHaveBeenCalledTimes(1);
  expect(document.activeElement).toBe(screen.getByRole("region", { name: "Theme" }));
  await user.keyboard("{Escape}");
  await waitFor(() => expect(at()).toBe("/achievements"));
});

it("saves who sees what right away, and puts it back when that fails", async () => {
  const user = userEvent.setup();
  let saved = DEFAULT_PRIVACY;
  vi.spyOn(api, "getPrivacy").mockImplementation(async () => saved);
  const save = vi.spyOn(api, "savePrivacy").mockImplementation(async (privacy) => (saved = privacy));
  open("/settings");
  const coins = await screen.findByRole("combobox", { name: /^Coins/ });
  await pick(user, coins, "Friends");
  await waitFor(() => expect(saved).toEqual({ ...DEFAULT_PRIVACY, coins: "friends" }));
  await user.click(screen.getByRole("button", { name: "Private" }));
  await waitFor(() => expect(new Set(Object.values(saved))).toEqual(new Set(["me"])));
  expect(screen.getByRole("button", { name: "Private" }).getAttribute("aria-pressed")).toBe("true");

  save.mockRejectedValueOnce(new Error("offline"));
  await user.click(screen.getByRole("button", { name: "Public" }));
  expect(await screen.findByText("Couldn't save. Try again.")).toBeTruthy();
  await waitFor(() => expect(coins.textContent).toBe("Only me"));
});
