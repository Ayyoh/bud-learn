import { ApiError } from "@budlearn/api-client";
import type { Deck, DirectChat, DirectMessage, Person, PinnedMessage } from "@budlearn/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/features/theme";
import { api } from "@/lib/api";
import { routeTree } from "@/routeTree.gen";
import { pick } from "@/lib/testing";

const person = (name: string): Person => ({ username: name.toLowerCase(), name, border: null, avatar: null, banner: null, bannerPicture: null });
const [ana, ben] = [person("Ana"), person("Ben")];
const now = () => new Date().toISOString();
const group = { id: crypto.randomUUID(), name: "Biology" };
const says = (text: string, mine = false, more: Partial<DirectMessage> = {}): DirectMessage => ({
  id: crypto.randomUUID(),
  mine,
  from: mine ? ana : ben,
  text,
  set: null,
  extra: null,
  bud: null,
  picture: null,
  replyTo: null,
  groupQuiz: null,
  session: null,
  reactions: [],
  seenBy: 0,
  deleted: false,
  canDelete: mine,
  canEdit: mine,
  edited: false,
  pinned: false,
  sentAt: now(),
  ...more,
});
const quizSet = { kind: "quiz", title: "Cells", score: null, added: false, addedBy: 0, sharedId: null, canAdd: false } as const;

let messages: DirectMessage[];
let pinned: PinnedMessage[];
const scroll = vi.fn();

beforeEach(() => {
  messages = [says("Hi all")];
  pinned = [];
  scroll.mockClear();
  Element.prototype.scrollIntoView = scroll;
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  vi.spyOn(api, "getCurrentUser").mockResolvedValue({ id: "1", name: "Ana", email: "a@b.c", createdAt: now() });
  vi.spyOn(api, "getFriends").mockResolvedValue({ username: "ana", listed: true, showOnline: true, takesRequests: true, showSeen: true, friends: [{ ...ben, online: false }], received: [], sent: [], blocked: [] });
  vi.spyOn(api, "listDirectChats").mockResolvedValue([]);
  vi.spyOn(api, "getGroupGoal").mockResolvedValue({ thisWeek: null, lastWeek: null });
  vi.spyOn(api, "getReportAccess").mockResolvedValue({ isModerator: false, open: 0 });
  vi.spyOn(api, "sayTyping").mockResolvedValue(null);
  vi.spyOn(api, "getDirectChat").mockImplementation(async (): Promise<DirectChat> => ({ person: null, group, canWrite: true, muted: false, messages, earlier: null, later: null, pinned }));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function open() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createRouter({ routeTree, context: { queryClient }, history: createMemoryHistory({ initialEntries: [`/messages/group/${group.id}`] }) });
  render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <RouterProvider router={router as never} />
      </ThemeProvider>
    </QueryClientProvider>,
  );
  return router;
}
const box = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Message Biology" });
const choose = async (user: ReturnType<typeof userEvent.setup>, button: string, item: string) => {
  await user.click(await screen.findByRole("button", { name: button }));
  await user.click(await screen.findByRole("menuitem", { name: item }));
};

it("changes a message, and keeps what was being written and what didn't get saved", async () => {
  const user = userEvent.setup();
  messages = [says("On Mnday", true)];
  const id = messages[0]?.id;
  const edit = vi
    .spyOn(api, "editDirectMessage")
    .mockRejectedValueOnce(new ApiError(500, "internal_error", "Try later."))
    .mockImplementation(async (_id, text) => {
      messages = messages.map((message) => ({ ...message, text, edited: true }));
      return null;
    });
  open();
  await user.type(await screen.findByRole("textbox", { name: "Message Biology" }), "Half a thought");
  await choose(user, "Options for your message", "Edit");
  await waitFor(() => expect(box().value).toBe("On Mnday"));
  await user.clear(box());
  await user.type(box(), "On Monday{Enter}");
  expect(await screen.findByText("Try later.")).toBeTruthy();
  expect(box().value).toBe("On Monday");
  await user.type(box(), "{Enter}");
  const log = within(screen.getByRole("log"));
  expect(await log.findByText("On Monday")).toBeTruthy();
  expect(log.getByText(/Edited/)).toBeTruthy();
  expect(edit).toHaveBeenLastCalledWith(id, "On Monday");
  expect(box().value).toBe("Half a thought");
  await user.clear(box());

  // Not anymore when it has been a while.
  cleanup();
  messages = [says("Old", true, { sentAt: new Date(Date.now() - 20 * 60_000).toISOString() })];
  open();
  await user.click(await screen.findByRole("button", { name: "Options for your message" }));
  expect(await screen.findByRole("menuitem", { name: "Pin for everyone" })).toBeTruthy();
  expect(screen.queryByRole("menuitem", { name: "Edit" })).toBeNull();
});

it("pins a message, and goes to one that isn't loaded", async () => {
  const user = userEvent.setup();
  const far = says("Exam on Friday", false, { pinned: true });
  const near = messages[0] as DirectMessage;
  const short = { mine: false, from: "Ben", set: null, extra: null, picture: false, deleted: false };
  pinned = [
    { ...short, id: crypto.randomUUID(), position: 9, text: "Chapter 7", extra: "session", startsAt: "2027-01-08T15:00:00.000Z" },
    { ...short, id: far.id, position: 7, text: far.text, startsAt: null },
  ];
  const pin = vi.spyOn(api, "pinMessage").mockResolvedValue(null);
  vi.mocked(api.getDirectChat).mockImplementation(async (_to, span) => ({
    person: null, group, canWrite: true, muted: false, pinned, earlier: null,
    messages: span && "around" in span ? [far] : span ? [says("In between")] : [near],
    later: span && "around" in span ? 8 : null,
  }));
  open();
  await choose(user, "Options for Ben's message", "Pin for everyone");
  expect(pin).toHaveBeenCalledWith(near.id, true);
  const bar = within(screen.getByRole("list", { name: "Pinned" }));
  expect(bar.getAllByRole("button")).toHaveLength(1);
  expect(bar.getByRole("button").textContent).toContain("Chapter 7");
  await user.click(screen.getByRole("button", { name: "Show 1 more pinned" }));
  await user.click(bar.getByRole("button", { name: /Exam on Friday/ }));
  const log = within(screen.getByRole("log"));
  expect(await log.findByText("Exam on Friday")).toBeTruthy();
  expect(api.getDirectChat).toHaveBeenCalledWith({ groupId: group.id }, { around: 7 }, expect.anything());
  await waitFor(() => expect(document.activeElement?.textContent).toContain("Exam on Friday"));
  await user.click(screen.getByRole("button", { name: "Show later messages" }));
  expect(await log.findByText("In between")).toBeTruthy();
  expect(api.getDirectChat).toHaveBeenLastCalledWith({ groupId: group.id }, { after: 8 }, expect.anything());
  await user.click(screen.getByRole("button", { name: "Latest messages" }));
  expect(await log.findByText("Hi all")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Latest messages" })).toBeNull();
});

it("searches the chat and opens what it found", async () => {
  const user = userEvent.setup();
  const id = messages[0]?.id as string;
  const search = vi.spyOn(api, "searchDirectChat").mockResolvedValue([{ id, position: 3, mine: false, from: "Ben", text: "…about Osmosis today", sentAt: now() }]);
  open();
  await user.click(await screen.findByRole("button", { name: "Search this chat" }));
  await user.type(screen.getByRole("searchbox", { name: "Search this chat" }), "osmosis");
  const found = await screen.findByRole("list", { name: "Found messages" });
  expect(search).toHaveBeenCalledWith({ groupId: group.id }, "osmosis", expect.anything());
  expect(found.querySelector("mark")?.textContent).toBe("Osmosis");
  await user.click(within(found).getByRole("button"));
  await waitFor(() => expect(document.activeElement?.getAttribute("data-message")).toBe(id));
  expect(screen.queryByRole("search")).toBeNull();
});

it("saves an answer as a flashcard, in a deck or a new one", async () => {
  const user = userEvent.setup();
  const question = { id: crypto.randomUUID(), mine: true, from: "Ana", text: "@Bud what is a cell?", set: null, extra: null, picture: false, deleted: false };
  messages = [says("The smallest living thing.", false, { bud: "done", replyTo: question })];
  const deck = { id: crypto.randomUUID(), title: "Biology words", status: "ready", cardCount: 3 } as Deck;
  vi.spyOn(api, "listDecks").mockResolvedValue([deck]);
  const add = vi.spyOn(api, "addFlashcard").mockResolvedValue({} as never);
  const create = vi.spyOn(api, "createOwnDeck").mockResolvedValue({ id: crypto.randomUUID() });
  open();
  await choose(user, "Options for Bud's message", "Save as flashcard");
  await user.click(await screen.findByRole("button", { name: "Save card" }));
  expect(await screen.findByText("Saved to Biology words.")).toBeTruthy();
  const card = { front: "what is a cell?", back: "The smallest living thing.", difficulty: "medium" };
  expect(add).toHaveBeenCalledWith(deck.id, card);
  await user.click(screen.getByRole("button", { name: "Done" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

  await choose(user, "Options for Bud's message", "Save as flashcard");
  await pick(user, await screen.findByRole("combobox", { name: "Deck" }), "New deck…");
  await user.click(screen.getByRole("button", { name: "Save card" }));
  expect(await screen.findByText("Enter a title.")).toBeTruthy();
  await user.type(screen.getByRole("textbox", { name: "Name of the deck" }), "Cells");
  await user.click(screen.getByRole("button", { name: "Save card" }));
  expect(await screen.findByText("Saved to Cells.")).toBeTruthy();
  expect(create).toHaveBeenCalledWith({ title: "Cells", topicId: null, cards: [card] });
});

it("starts a group quiz, and shows scores only to those who finished", async () => {
  const user = userEvent.setup();
  const quizId = crypto.randomUUID();
  vi.spyOn(api, "listQuizzes").mockResolvedValue([{ id: quizId, title: "Cells", status: "ready", questionCount: 5 } as never]);
  vi.spyOn(api, "listDecks").mockResolvedValue([{ id: "x", title: "A deck", status: "ready", cardCount: 3 } as Deck]);
  const share = vi.spyOn(api, "share").mockResolvedValue(null);
  open();
  await choose(user, "Add to your message", "Group quiz");
  const library = within(await screen.findByRole("dialog", { name: "Group quiz for Biology" }));
  expect(await library.findByText("5 questions")).toBeTruthy();
  expect(library.queryByText("A deck")).toBeNull();
  await user.click(library.getByRole("button", { name: "Start Cells" }));
  expect(share).toHaveBeenCalledWith({ to: { groupId: group.id }, item: { type: "group_quiz", id: quizId } });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

  cleanup();
  messages = [
    says("", true, { set: quizSet, groupQuiz: { finished: 2, quizId, canStart: false, scores: [{ ...ben, score: 90, isMe: false }, { ...ana, score: 70, isMe: true }] } }),
    says("", false, { set: { ...quizSet, title: "Plants" }, groupQuiz: { finished: 1, quizId: null, canStart: true, scores: null } }),
  ];
  const copyId = crypto.randomUUID();
  const add = vi.spyOn(api, "addSentSet").mockResolvedValue({ kind: "quiz", id: copyId });
  const router = open();
  expect((await screen.findByRole("list", { name: "Scores in Cells" })).textContent).toMatch(/Ben90%.*You70%/);
  expect(screen.getByText("1 finished")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Take Plants" }));
  await waitFor(() => expect(router.state.location.pathname).toBe(`/quizzes/${copyId}`));
  expect(add).toHaveBeenCalledWith(messages[1]?.id);
});

it("plans a study session, and lets members say they come", async () => {
  const user = userEvent.setup();
  const plan = vi.spyOn(api, "planSession").mockResolvedValue(null);
  open();
  await choose(user, "Add to your message", "Study session");
  const form = within(await screen.findByRole("form", { name: "Plan a study session" }));
  await user.click(form.getByRole("button", { name: "Send to the group" }));
  expect(form.getByText("Say what you will study.")).toBeTruthy();
  await user.type(form.getByRole("textbox", { name: "What will you study?" }), "Chapter 7");
  await pick(user, form.getByRole("combobox", { name: "How long" }), "90 minutes");
  await user.click(form.getByRole("button", { name: "Send to the group" }));
  await waitFor(() => expect(plan).toHaveBeenCalledTimes(1));
  expect(plan.mock.calls[0]?.[1]).toMatchObject({ title: "Chapter 7", minutes: 90 });
  expect(new Date(plan.mock.calls[0]?.[1].startsAt ?? "").getHours()).toBe(16);

  cleanup();
  const session = { title: "Chapter 7", minutes: 60, coming: [ben], isComing: false };
  messages = [
    says("", false, { session: { ...session, startsAt: new Date(Date.now() - 2 * 3_600_000).toISOString() } }),
    says("", false, { session: { ...session, title: "Chapter 8", startsAt: new Date(Date.now() + 3_600_000).toISOString() } }),
  ];
  const join = vi.spyOn(api, "joinSession").mockResolvedValue(null);
  open();
  expect(await screen.findByText("Study session · Over")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "I'm coming" }));
  expect(join).toHaveBeenCalledWith(messages[1]?.id, true, expect.any(String));
});
