import { type Friends, NO_PICTURES, type Notification, type Person, PLAIN_LOOK, type ProfileCard, type Relation } from "@budlearn/contracts";
import { ApiError } from "@budlearn/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/features/theme";
import { api } from "@/lib/api";
import { routeTree } from "@/routeTree.gen";

const id = "0b0e7a52-3c0c-4c55-9a0e-6d1f7f7f0001";
const person = (name: string): Person => ({ username: name.toLowerCase(), name, border: null, avatar: null, banner: null, bannerPicture: null });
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
  coins: null, rivals: null,
};
let friends: Friends;

beforeEach(() => {
  friends = { username: "ana", listed: true, showOnline: true, takesRequests: true, showSeen: true, friends: [{ ...ben, online: false }], received: [cy], sent: [dan], blocked: [eve] };
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.spyOn(api, "getCurrentUser").mockResolvedValue({ id: "1", name: "Ana Réyes", email: "a@b.c", createdAt: card.joinedAt });
  vi.spyOn(api, "listReminders").mockResolvedValue([]);
  vi.spyOn(api, "getRewards").mockRejectedValue(new Error("not needed"));
  vi.spyOn(api, "getFriends").mockImplementation(async () => friends);
  vi.spyOn(api, "listNotifications").mockResolvedValue([]);
  vi.spyOn(api, "listChallenges").mockResolvedValue([]);
  vi.spyOn(api, "findPeople").mockResolvedValue([]);
  vi.spyOn(api, "suggestFriends").mockResolvedValue([]);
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

it("changes the username they were given", async () => {
  const user = userEvent.setup();
  const save = vi
    .spyOn(api, "setUsername")
    .mockRejectedValueOnce(new ApiError(409, "conflict", "Someone already has this username."))
    .mockImplementation(async (username) => ({ username }));
  open("/settings");
  const input = await screen.findByLabelText<HTMLInputElement>("Username");
  const form = within(input.closest("form") as HTMLElement);
  expect(input.value).toBe("ana");
  const change = async (name: string) => {
    await user.clear(input);
    await user.type(input, name);
    await user.click(form.getByRole("button", { name: "Save" }));
  };
  await change("ben");
  expect(await form.findByText("Someone already has this username.")).toBeTruthy();
  await change("1x");
  expect(await form.findByText("Use at least 3 characters.")).toBeTruthy();
  await change("Ana_1");
  expect(await form.findByText("Saved")).toBeTruthy();
  expect(save.mock.calls.map(([name]) => name)).toEqual(["ben", "ana_1"]);
});

it("lists friends and requests, and answers, adds and removes them", async () => {
  const user = userEvent.setup();
  vi.spyOn(api, "addFriend").mockImplementation(async () => {
    friends = { ...friends, received: [], friends: [{ ...ben, online: false }, { ...cy, online: false }] };
    return null;
  });
  const remove = vi.spyOn(api, "removeFriend").mockImplementation(async () => {
    friends = { ...friends, friends: [{ ...cy, online: false }] };
    return null;
  });
  const { router } = open("/friends");
  await user.click(await screen.findByRole("button", { name: "Accept Cy" }));
  await waitFor(() => expect(section(/^Your friends/).getByText("Cy")).toBeTruthy());
  expect(screen.queryByRole("heading", { name: "Friend requests" })).toBeNull();
  expect(section("Waiting for an answer").getByRole("button", { name: "Cancel the request to Dan" })).toBeTruthy();
  expect(section("Blocked").getByRole("button", { name: "Unblock Eve" })).toBeTruthy();

  await user.click(screen.getByRole("button", { name: "More for Ben" }));
  await user.click(await screen.findByRole("menuitem", { name: "Remove friend" }));
  expect(remove).not.toHaveBeenCalled();
  await user.click(within(await screen.findByRole("alertdialog", { name: "Remove Ben as a friend?" })).getByRole("button", { name: "Remove" }));
  await waitFor(() => expect(screen.queryByRole("button", { name: "More for Ben" })).toBeNull());
  expect(remove.mock.lastCall?.[0]).toBe("ben");
  expect(router.state.location.pathname).toBe("/friends");
});

it("shows someone's profile with what fits the two of them", async () => {
  const user = userEvent.setup();
  let relation: Relation = "none";
  vi.spyOn(api, "getPerson").mockImplementation(async (username) => {
    if (username !== "ben") throw new ApiError(404, "not_found", "Nobody has this username.");
    return { relation, canAsk: true, card };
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
  vi.spyOn(api, "markNotificationRead").mockRejectedValue(new Error("offline"));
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
  // The page shows both by itself, so they are only news elsewhere.
  expect(screen.getAllByRole("button", { name: "Notifications" }).length).toBeGreaterThan(0);
  await router.navigate({ to: "/progress" });
  const [bell] = await screen.findAllByRole("button", { name: "Notifications, 2 new" });
  await user.click(bell as HTMLElement);
  const list = within(await screen.findByRole("dialog", { name: "Notifications" }));
  expect(list.getByRole("link", { name: /Cy wants to be your friend/ })).toBeTruthy();
  expect(read).not.toHaveBeenCalled();
  await user.click(list.getByRole("link", { name: /Ben shared “Cells” with you/ }));
  await waitFor(() => expect(router.state.location.hash).toBe("shared"));
  await waitFor(() => expect(screen.getAllByRole("button", { name: "Notifications" }).length).toBeGreaterThan(0));
  expect(read).toHaveBeenCalledTimes(1);
});

it("shows finished work, milestones and a missed challenge that can be returned", async () => {
  const user = userEvent.setup();
  const item = { read: false, createdAt: new Date().toISOString() };
  const idAt = (index: number) => id.replace("0001", `000${index}`);
  vi.mocked(api.listNotifications).mockResolvedValue([
    { ...item, id: idAt(1), kind: "challenge_missed", person: ben, detail: "math" },
    { ...item, id: idAt(2), kind: "quiz_ready", targetId: id, detail: "Cells" },
    { ...item, id: idAt(3), kind: "guide_failed", targetId: id, detail: "Notes.pdf" },
    { ...item, id: idAt(4), kind: "level_up", detail: "5" },
    { ...item, id: idAt(5), kind: "rank_up", detail: "134" },
    { ...item, id: idAt(6), kind: "achievement", detail: "first_quiz" },
  ]);
  vi.spyOn(api, "markNotificationsRead").mockResolvedValue(null);
  vi.spyOn(api, "getBattles").mockResolvedValue({ record: { mmr: 0, best: 0, wins: 0, losses: 0, draws: 0 }, activeId: null, recent: [] });
  vi.spyOn(api, "getPerson").mockResolvedValue({ relation: "friends", canAsk: true, card });
  const { router } = open("/friends");
  const [bell] = await screen.findAllByRole("button", { name: "Notifications, 6 new" });
  await user.click(bell as HTMLElement);
  const list = within(await screen.findByRole("dialog", { name: "Notifications" }));
  const leadsTo = (name: RegExp) => list.getByRole("link", { name }).getAttribute("href");
  expect(leadsTo(/Your quiz “Cells” is ready/)).toBe(`/quizzes/${id}`);
  expect(leadsTo(/The study guide for “Notes.pdf” couldn't be written/)).toBe(`/documents/${id}`);
  expect(leadsTo(/You reached level 5/)).toBe("/rewards");
  expect(leadsTo(/You reached Apprentice II/)).toBe("/battles");
  expect(leadsTo(/Achievement unlocked: First steps/)).toBe("/achievements");
  expect(list.getByText(/challenged you to a battle in Math/)).toBeTruthy();
  await user.click(list.getByRole("button", { name: "Challenge Ben back" }));
  expect(await screen.findByRole("dialog", { name: "Challenge" })).toBeTruthy();
  expect(await screen.findByRole("button", { name: "Challenge Ben" })).toBeTruthy();
  expect(router.state.location.pathname).toBe("/friends");
});

it("adds what a friend shared, and sends a quiz to a friend", async () => {
  const user = userEvent.setup();
  vi.mocked(api.listSharedSets).mockResolvedValue([{ id, kind: "quiz", title: "Cells", size: 1, from: ben, sharedAt: new Date().toISOString() }]);
  const quiz = { id, title: "Cells", own: false, sharedBy: "Ben", topic: null, document: null, status: "ready", error: null, coverage: null, createdAt: card.joinedAt, difficulty: "easy", questionCount: 1, attemptCount: 0, bestScore: null, questions: [], attempts: [] } as const;
  vi.spyOn(api, "getQuiz").mockResolvedValue({ ...quiz, questions: [], attempts: [] });
  const add = vi.spyOn(api, "addSharedSet").mockResolvedValue({ kind: "quiz", id });
  const share = vi.spyOn(api, "share").mockResolvedValue(null);
  const { router } = open("/friends");
  expect((await screen.findByText(/^1 question · From Ben/)).textContent).toContain("Today");
  await user.click(screen.getByRole("button", { name: "Add Cells to your library" }));
  await waitFor(() => expect(router.state.location.pathname).toBe(`/quizzes/${id}`));
  expect(add).toHaveBeenCalledWith(id);
  expect(await screen.findByText("Shared by Ben. Check important facts.")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Share quiz" }));
  await user.click(await screen.findByRole("button", { name: "Send to Ben" }));
  expect(await screen.findByRole("button", { name: "Sent to Ben" })).toBeTruthy();
  expect(share).toHaveBeenCalledWith({ to: { username: "ben" }, item: { type: "quiz", id } });
});

it("suggests people and close matches, who can only be added from their profile", async () => {
  const user = userEvent.setup();
  friends = { username: "ana", listed: true, showOnline: true, takesRequests: true, showSeen: true, friends: [], received: [], sent: [], blocked: [] };
  const [freddie, freddy] = [person("Freddie"), person("Freddy")];
  const find = vi.mocked(api.findPeople).mockImplementation(async (search) => (search === "freddie" ? [freddie, freddy] : []));
  vi.mocked(api.suggestFriends).mockResolvedValue([{ ...ben, banner: "sunset", mutual: 2 }]);
  let relation: Relation = "none";
  vi.spyOn(api, "getPerson").mockImplementation(async (username) => ({ relation, canAsk: true, card: { ...card, username, name: "Freddie" } }));
  const add = vi.spyOn(api, "addFriend").mockImplementation(async () => {
    relation = "sent";
    friends = { ...friends, sent: [freddie] };
    return null;
  });
  // Suggestions are on a page of their own, however long the list of friends gets.
  const { router } = open("/friends");
  await user.click(await screen.findByRole("link", { name: "Friend suggestions" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/friend-suggestions"));
  const suggested = await screen.findByRole("button", { name: /Ben/ });
  expect(suggested.querySelector("[data-banner=sunset]")).toBeTruthy();
  expect(suggested.textContent).toContain("2 friends in common");
  await user.click(suggested);
  expect(await screen.findByRole("dialog", { name: "Profile" })).toBeTruthy();
  await user.click(await screen.findByRole("button", { name: "Close profile" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await user.click(within(screen.getByRole("main")).getByRole("link", { name: "Friends" }));
  await screen.findByRole("heading", { name: /^Your friends/ });
  expect(screen.queryByRole("button", { name: /Ben/ })).toBeNull();
  await user.type(screen.getByRole("searchbox", { name: "Find people" }), "freddie");
  const results = within(await screen.findByRole("list", { name: "Search results" }));
  expect(results.getAllByRole("button")).toHaveLength(2);
  // One request for the whole word, not one for every letter.
  expect(find.mock.calls.map(([search]) => search)).toEqual(["freddie"]);
  expect(screen.queryByRole("button", { name: "Add friend" })).toBeNull();

  await user.click(results.getByRole("button", { name: /@freddie/ }));
  const window = within(await screen.findByRole("dialog", { name: "Profile" }));
  expect(await window.findByRole("heading", { level: 1, name: "Freddie" })).toBeTruthy();
  expect(window.getByRole("button", { name: "Block" })).toBeTruthy();
  await user.click(window.getByRole("button", { name: "Add friend" }));
  expect(await window.findByRole("button", { name: "Cancel the request to Freddie" })).toBeTruthy();
  expect(add.mock.lastCall?.[0]).toBe("freddie");
  await user.click(window.getByRole("button", { name: "Close profile" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

  await user.clear(screen.getByRole("searchbox", { name: "Find people" }));
  await user.type(screen.getByRole("searchbox", { name: "Find people" }), "zzz");
  expect(await screen.findByText("Nobody found. Check the spelling.")).toBeTruthy();
});

it("suggests someone again as soon as their request is declined", async () => {
  const user = userEvent.setup();
  friends = { ...friends, friends: [], received: [ben], sent: [], blocked: [] };
  const suggest = vi.mocked(api.suggestFriends).mockImplementation(async () =>
    friends.received.length > 0 ? [{ ...dan, mutual: 0 }] : [{ ...ben, mutual: 0 }, { ...dan, mutual: 0 }],
  );
  vi.spyOn(api, "removeFriend").mockImplementation(async () => {
    friends = { ...friends, received: [] };
    return null;
  });
  const { router } = open("/friend-suggestions");
  await screen.findByRole("button", { name: /Dan/ });
  expect(screen.queryByRole("button", { name: /Ben/ })).toBeNull();
  await act(() => router.navigate({ to: "/friends" }));
  await user.click(await screen.findByRole("button", { name: /Decline/ }));
  await waitFor(() => expect(suggest).toHaveBeenLastCalledWith(["ben", "dan"]));
  await act(() => router.navigate({ to: "/friend-suggestions" }));
  expect(await screen.findByRole("button", { name: /Ben/ })).toBeTruthy();
});

it("lets a student stay out of the suggestions", async () => {
  const user = userEvent.setup();
  const save = vi.spyOn(api, "setListed").mockImplementation(async (listed) => ({ listed }));
  open("/settings");
  const choice = await screen.findByRole<HTMLInputElement>("checkbox", { name: /Suggest me to others/ });
  expect(choice.checked).toBe(true);
  await user.click(choice);
  await waitFor(() => expect(choice.checked).toBe(false));
  expect(save.mock.lastCall?.[0]).toBe(false);
});

it("shows who is online and lets a student hide it", async () => {
  const user = userEvent.setup();
  const sign = vi.spyOn(api, "sayOnline").mockResolvedValue(null);
  friends = { ...friends, friends: [{ ...ben, online: true }, { ...dan, online: false }], sent: [] };
  open("/friends");
  const list = await waitFor(() => section(/^Your friends/));
  expect(list.getByRole("button", { name: /^Ben/ }).textContent).toContain("Online · @ben");
  expect(list.getByRole("button", { name: /^Dan/ }).textContent).not.toContain("Online");
  expect(sign).toHaveBeenCalled();
  cleanup();

  const save = vi.spyOn(api, "setShowOnline").mockImplementation(async (showOnline) => ({ showOnline }));
  open("/settings");
  const choice = await screen.findByRole<HTMLInputElement>("checkbox", { name: /Show when I'm online/ });
  await user.click(choice);
  await waitFor(() => expect(choice.checked).toBe(false));
  expect(save.mock.lastCall?.[0]).toBe(false);
});

it("ranks the week, and always shows the student in it", async () => {
  const user = userEvent.setup();
  const others = Array.from({ length: 6 }, (_, index) => ({ ...person(`Friend${index}`), xp: 100 - index, place: index + 1, isMe: false }));
  const ranking = vi.spyOn(api, "getWeeklyRanking").mockResolvedValue([...others, { ...person("Ana"), xp: 3, place: 7, isMe: true }]);
  open("/friends");
  await screen.findByRole("heading", { name: "This week" });
  const list = section("This week");
  expect(list.getAllByRole("listitem")).toHaveLength(6);
  expect(list.getAllByRole("listitem").at(-1)?.textContent).toBe("7AAna (you)3 XP");
  await user.click(list.getByRole("button", { name: "Show all 7" }));
  expect(list.getAllByRole("listitem")).toHaveLength(7);
  cleanup();
  // Nobody to compare with.
  ranking.mockResolvedValue([{ ...person("Ana"), xp: 3, place: 1, isMe: true }]);
  open("/friends");
  await screen.findByRole("heading", { name: /^Your friends/ });
  await waitFor(() => expect(ranking).toHaveBeenCalledTimes(2));
  expect(screen.queryByRole("heading", { name: "This week" })).toBeNull();
});

it("keeps the bell quiet about what the page already shows", async () => {
  const news = (targetId: string, newsId: string): Notification => ({ id: newsId, kind: "quiz_ready", targetId, detail: "Cells", read: false, createdAt: card.joinedAt });
  const other = "0b0e7a52-3c0c-4c55-9a0e-6d1f7f7f0002";
  vi.mocked(api.listNotifications).mockResolvedValue([news(id, id), news(other, other)]);
  vi.spyOn(api, "getQuiz").mockRejectedValue(new Error("not needed"));
  const read = vi.spyOn(api, "markNotificationRead").mockResolvedValue(null);
  open(`/quizzes/${id}`);
  expect((await screen.findAllByRole("button", { name: "Notifications, 1 new" })).length).toBeGreaterThan(0);
  await waitFor(() => expect(read).toHaveBeenCalledWith(id));
  expect(read).not.toHaveBeenCalledWith(other);
});

it("starts a long list of friends short, and searches it", async () => {
  const user = userEvent.setup();
  friends = { ...friends, friends: Array.from({ length: 12 }, (_, index) => ({ ...person(`Pal${index}`), online: false })) };
  open("/friends");
  await screen.findByRole("heading", { name: "Your friends 12" });
  const list = section("Your friends 12");
  expect(list.getAllByRole("listitem")).toHaveLength(10);
  await user.click(list.getByRole("button", { name: "Show all 12" }));
  expect(list.getAllByRole("listitem")).toHaveLength(12);
  await user.click(list.getByRole("button", { name: "Show fewer" }));
  // Also finds those that aren't shown.
  await user.type(list.getByRole("searchbox"), "@PAL11");
  expect(list.getAllByRole("listitem")).toHaveLength(1);
  await user.type(list.getByRole("searchbox"), "x");
  expect(list.getByText("None of your friends match that.")).toBeTruthy();
});

it("opens the friends someone battled from their profile, and goes back", async () => {
  const user = userEvent.setup();
  const versus = (name: string, isMe: boolean) => ({ ...person(name), wins: 4, losses: 2, draws: 1, isMe });
  vi.spyOn(api, "getPerson").mockImplementation(async (username) =>
    username === "ben"
      ? { relation: "friends", canAsk: false, card: { ...card, rivals: [versus("Zoe", false), versus("Ana", true)] } }
      : { relation: "none", canAsk: false, card: { ...card, username, name: "Zoe" } },
  );
  open("/friends");
  await user.click(await screen.findByRole("button", { name: /^Ben/ }));
  const window = within(await screen.findByRole("dialog", { name: "Profile" }));
  const rivals = within((await window.findByRole("heading", { name: "Battles with friends" })).closest("section") as HTMLElement);
  expect(rivals.getAllByRole("listitem").map((item) => item.textContent)).toEqual(["AAna (you)4 won · 2 lost · 1 draw4 – 2", "ZZoe4 won · 2 lost · 1 draw4 – 2"]);
  // One's own profile isn't somewhere to go from here.
  expect(rivals.getAllByRole("button")).toHaveLength(1);
  await user.click(rivals.getByRole("button"));
  expect(await window.findByRole("heading", { level: 1, name: "Zoe" })).toBeTruthy();
  expect(window.getByText("You can't send them a friend request right now.")).toBeTruthy();
  expect(window.queryByRole("button", { name: "Add friend" })).toBeNull();
  await user.click(window.getByRole("button", { name: "Back" }));
  expect(await window.findByRole("heading", { level: 1, name: "Ben" })).toBeTruthy();
  expect(window.queryByRole("button", { name: "Back" })).toBeNull();
});
