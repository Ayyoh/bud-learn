import { type Friends, NO_PICTURES, type Notification, type Person, PLAIN_LOOK, type ProfileCard, type Relation } from "@budlearn/contracts";
import { ApiError } from "@budlearn/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/features/theme";
import { api } from "@/lib/api";
import { routeTree } from "@/routeTree.gen";
import { suggestUsername } from "./username-form";

const id = "0b0e7a52-3c0c-4c55-9a0e-6d1f7f7f0001";
const person = (name: string): Person => ({ username: name.toLowerCase(), name, border: null, avatar: null });
const [ben, cy, dan, eve] = ["Ben", "Cy", "Dan", "Eve"].map(person) as [Person, Person, Person, Person];
const card: ProfileCard = {
  name: "Ben",
  username: "ben",
  joinedAt: "2026-01-01T00:00:00.000Z",
  look: PLAIN_LOOK,
  pictures: NO_PICTURES,
  level: { xp: 350 },
  streak: null,
  achievements: null,
  subjects: null,
  results: null,
  battles: null,
  coins: null,
};
let friends: Friends;

beforeEach(() => {
  friends = { username: "ana", friends: [ben], received: [cy], sent: [dan], blocked: [eve] };
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.spyOn(api, "getCurrentUser").mockResolvedValue({ id: "1", name: "Ana Réyes", email: "a@b.c", createdAt: card.joinedAt });
  vi.spyOn(api, "listReminders").mockResolvedValue([]);
  vi.spyOn(api, "getRewards").mockRejectedValue(new Error("not needed"));
  vi.spyOn(api, "getFriends").mockImplementation(async () => friends);
  vi.spyOn(api, "listNotifications").mockResolvedValue([]);
  vi.spyOn(api, "listChallenges").mockResolvedValue([]);
  vi.spyOn(api, "listSharedSets").mockResolvedValue([]);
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
  return { router, queryClient };
}
const section = (name: string | RegExp) => within(screen.getByRole("heading", { name }).closest("section") as HTMLElement);

it("asks for a username first, and suggests one", async () => {
  const user = userEvent.setup();
  friends = { username: null, friends: [], received: [], sent: [], blocked: [] };
  const save = vi
    .spyOn(api, "setUsername")
    .mockRejectedValueOnce(new ApiError(409, "conflict", "Someone already has this username."))
    .mockImplementation(async (username) => ({ username }));
  open("/friends");
  const input = await screen.findByLabelText<HTMLInputElement>("Username");
  expect(input.value).toBe("ana_reyes");
  await user.click(screen.getByRole("button", { name: "Use this username" }));
  expect(await screen.findByText("Someone already has this username.")).toBeTruthy();
  await user.clear(input);
  await user.type(input, "1x");
  await user.click(screen.getByRole("button", { name: "Use this username" }));
  expect(await screen.findByText("Use at least 3 characters.")).toBeTruthy();
  await user.clear(input);
  await user.type(input, "Ana_1");
  await user.click(screen.getByRole("button", { name: "Use this username" }));
  expect(await screen.findByText("@ana_1")).toBeTruthy();
  expect(save.mock.calls.map(([name]) => name)).toEqual(["ana_reyes", "ana_1"]);
  expect(["李雷", "  7up Fan ", "X"].map(suggestUsername)).toEqual(["", "up_fan", ""]);
});

it("lists friends and requests, and answers, adds and removes them", async () => {
  const user = userEvent.setup();
  const add = vi.spyOn(api, "addFriend").mockImplementation(async (username) => {
    if (username === "nobody") throw new ApiError(404, "not_found", "Nobody has this username. Check the spelling.");
    if (username === "cy") friends = { ...friends, received: [], friends: [ben, cy] };
    return null;
  });
  const remove = vi.spyOn(api, "removeFriend").mockImplementation(async () => {
    friends = { ...friends, friends: [cy] };
    return null;
  });
  const { router } = open("/friends");
  await user.click(await screen.findByRole("button", { name: "Accept Cy" }));
  await waitFor(() => expect(section(/^Your friends/).getByText("Cy")).toBeTruthy());
  expect(screen.queryByRole("heading", { name: "Friend requests" })).toBeNull();
  expect(section("Waiting for an answer").getByRole("button", { name: "Cancel the request to Dan" })).toBeTruthy();
  expect(section("Blocked").getByRole("button", { name: "Unblock Eve" })).toBeTruthy();

  const input = screen.getByLabelText<HTMLInputElement>("Add a friend");
  await user.type(input, "nobody{Enter}");
  expect(await screen.findByText("Nobody has this username. Check the spelling.")).toBeTruthy();
  await user.clear(input);
  await user.type(input, "@Fay{Enter}");
  expect(await screen.findByText("Sent to @fay.")).toBeTruthy();
  expect(add.mock.lastCall?.[0]).toBe("fay");
  expect(input.value).toBe("");

  await user.click(screen.getByRole("button", { name: "More for Ben" }));
  await user.click(await screen.findByRole("menuitem", { name: "Remove friend" }));
  expect(remove).not.toHaveBeenCalled();
  await user.click(within(await screen.findByRole("alertdialog", { name: "Remove Ben as a friend?" })).getByRole("button", { name: "Remove" }));
  await waitFor(() => expect(screen.queryByRole("link", { name: /Ben/ })).toBeNull());
  expect(remove.mock.lastCall?.[0]).toBe("ben");
  await user.click(screen.getByRole("link", { name: "Battle Cy" }));
  await waitFor(() => expect(router.state.location.href).toBe("/battles?friend=cy"));
});

it("shows someone's profile with what fits the two of them", async () => {
  const user = userEvent.setup();
  let relation: Relation = "none";
  vi.spyOn(api, "getPerson").mockImplementation(async (username) => {
    if (username !== "ben") throw new ApiError(404, "not_found", "Nobody has this username.");
    return { relation, card };
  });
  vi.spyOn(api, "addFriend").mockImplementation(async () => {
    relation = "sent";
    return null;
  });
  const { router } = open("/people/Ben");
  expect(await screen.findByRole("heading", { level: 1, name: "Ben" })).toBeTruthy();
  expect(screen.getByText(/^@ben · Joined/)).toBeTruthy();
  expect(screen.getByText("Ben may show more to friends.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Change profile picture" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Add friend" }));
  expect(await screen.findByRole("button", { name: "Cancel the request to Ben" })).toBeTruthy();
  await router.navigate({ to: "/people/$username", params: { username: "ghost" } } as never);
  expect(await screen.findByText("Nobody has this username")).toBeTruthy();
});

it("tells what is new, brings the page up to date, and reads it when closed", async () => {
  const user = userEvent.setup();
  friends = { ...friends, received: [] };
  let news: Notification[] = [];
  vi.mocked(api.listNotifications).mockImplementation(async () => news);
  const read = vi.spyOn(api, "markNotificationsRead").mockImplementation(async () => {
    news = news.map((item) => ({ ...item, read: true }));
    return null;
  });
  const { queryClient, router } = open("/friends");
  await screen.findByRole("heading", { name: /^Your friends/ });
  expect(screen.queryByRole("heading", { name: "Friend requests" })).toBeNull();
  const item = { detail: "", read: false, createdAt: new Date().toISOString() };
  news = [
    { ...item, id, kind: "friend_request", person: cy },
    { ...item, id: id.replace("0001", "0002"), kind: "set_shared", person: ben, detail: "Cells" },
  ];
  friends = { ...friends, received: [cy] };
  await queryClient.invalidateQueries({ queryKey: ["notifications"] });
  expect(await screen.findByRole("heading", { name: "Friend requests" })).toBeTruthy();
  const [bell] = screen.getAllByRole("button", { name: "Notifications, 2 new" });
  await user.click(bell as HTMLElement);
  const list = within(await screen.findByRole("dialog", { name: "Notifications" }));
  expect(list.getByRole("link", { name: /Cy wants to be your friend/ })).toBeTruthy();
  expect(read).not.toHaveBeenCalled();
  await user.click(list.getByRole("link", { name: /Ben shared “Cells” with you/ }));
  await waitFor(() => expect(router.state.location.hash).toBe("shared"));
  await waitFor(() => expect(screen.getAllByRole("button", { name: "Notifications" }).length).toBeGreaterThan(0));
  expect(read).toHaveBeenCalledTimes(1);
});

it("adds what a friend shared, and sends a quiz to a friend", async () => {
  const user = userEvent.setup();
  vi.mocked(api.listSharedSets).mockResolvedValue([{ id, kind: "quiz", title: "Cells", size: 1, from: ben, sharedAt: new Date().toISOString() }]);
  const quiz = { id, title: "Cells", own: false, sharedBy: "Ben", topic: null, document: null, status: "ready", error: null, coverage: null, createdAt: card.joinedAt, difficulty: "easy", questionCount: 1, attemptCount: 0, bestScore: null, questions: [], attempts: [] } as const;
  vi.spyOn(api, "getQuiz").mockResolvedValue({ ...quiz, questions: [], attempts: [] });
  const add = vi.spyOn(api, "addSharedSet").mockResolvedValue({ kind: "quiz", id });
  const share = vi.spyOn(api, "shareSet").mockResolvedValue(null);
  const { router } = open("/friends");
  expect((await screen.findByText(/^1 question · From Ben/)).textContent).toContain("Today");
  await user.click(screen.getByRole("button", { name: "Add Cells to your library" }));
  await waitFor(() => expect(router.state.location.pathname).toBe(`/quizzes/${id}`));
  expect(add).toHaveBeenCalledWith(id);
  expect(await screen.findByText("Shared by Ben. Check important facts.")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Share quiz" }));
  await user.click(await screen.findByRole("button", { name: "Send to Ben" }));
  expect(await screen.findByRole("button", { name: "Sent to Ben" })).toBeTruthy();
  expect(share).toHaveBeenCalledWith({ kind: "quiz", setId: id, username: "ben" });
});
