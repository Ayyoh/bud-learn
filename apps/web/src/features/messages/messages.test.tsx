import { ApiError } from "@budlearn/api-client";
import type { Deck, DirectChat, DirectChatSummary, DirectMessage, Friends, Person, SentSet } from "@budlearn/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/features/theme";
import { api } from "@/lib/api";
import { showTyping } from "./typing";
import { routeTree } from "@/routeTree.gen";
import { pick } from "@/lib/testing";

const person = (name: string): Person => ({ username: name.toLowerCase(), name, border: null, avatar: null, banner: null, bannerPicture: null });
const [ben, cy] = [person("Ben"), person("Cy")];
const now = () => new Date().toISOString();
const ana = person("Ana");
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
const deckOf = (more: Partial<SentSet>): SentSet => ({ kind: "deck", title: "Cells", score: null, added: false, addedBy: 0, sharedId: null, canAdd: false, ...more });

let messages: DirectMessage[];
let unread: number;
let canWrite: boolean;
let muted: boolean;
let friends: Friends;

beforeEach(() => {
  messages = [says("Hi Ana!")];
  unread = 1;
  canWrite = true;
  muted = false;
  friends = { username: "ana", listed: true, showOnline: true, takesRequests: true, showSeen: true, friends: [{ ...ben, online: true }, { ...cy, online: false }], received: [], sent: [], blocked: [] };
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  vi.spyOn(api, "getCurrentUser").mockResolvedValue({ id: "1", name: "Ana", email: "a@b.c", createdAt: now() });
  vi.spyOn(api, "getFriends").mockImplementation(async () => friends);
  vi.spyOn(api, "listDirectChats").mockImplementation(async (): Promise<DirectChatSummary[]> => {
    const last = messages.at(-1);
    return last ? [{ person: ben, group: null, unread, muted, last: { ...last, from: last.from.name, extra: last.extra?.type ?? null, picture: last.picture !== null } }] : [];
  });
  vi.spyOn(api, "getDirectChat").mockImplementation(async (): Promise<DirectChat> => ({ person: ben, group: null, canWrite, muted, messages, earlier: null, later: null, pinned: [] }));
  vi.spyOn(api, "sayTyping").mockResolvedValue(null);
  vi.spyOn(api, "getReportAccess").mockResolvedValue({ isModerator: false, open: 0 });
  vi.spyOn(api, "readDirectChat").mockImplementation(async () => {
    unread = 0;
    return null;
  });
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

it("shows who wrote, reads what is opened and starts chats with other friends", async () => {
  const user = userEvent.setup();
  open("/messages");
  const chat = within(await screen.findByRole("list", { name: "Chats" })).getByRole("link");
  expect(chat.textContent).toContain("Hi Ana!");
  expect(chat.textContent).toContain("1 unread");
  expect(screen.getAllByRole("link", { name: /Messages.*1 unread/ }).length).toBeGreaterThan(0);
  expect(api.readDirectChat).not.toHaveBeenCalled();
  expect(screen.getByRole("link", { name: /Cy/ })).toBeTruthy();

  await user.click(chat);
  expect(within(await screen.findByRole("log")).getByText("Hi Ana!")).toBeTruthy();
  await waitFor(() => expect(screen.queryByText(/unread/)).toBeNull());
  expect(api.readDirectChat).toHaveBeenCalledTimes(1);
  expect(within(screen.getByRole("region", { name: "Messages with Ben" })).getByText("Online")).toBeTruthy();
});

it("shows a message at once, and lets a failed one be sent again as the same message", async () => {
  const user = userEvent.setup();
  const send = vi
    .spyOn(api, "sendDirectMessage")
    .mockRejectedValueOnce(new ApiError(429, "rate_limited", "Wait a minute."))
    .mockImplementation(async (_username, { id, text }) => {
      messages = [...messages, { ...says(text, true), id }];
      return null;
    });
  open("/messages/ben");
  await user.type(await screen.findByRole("textbox", { name: "Message Ben" }), "Ready?{Enter}");
  const log = within(screen.getByRole("log"));
  expect(log.getByText("Ready?")).toBeTruthy();
  expect(await log.findByText("Wait a minute.")).toBeTruthy();
  await user.click(log.getByRole("button", { name: "Try again" }));
  await waitFor(() => expect(log.queryByText(/Wait|Sending/)).toBeNull());
  expect(log.getAllByText("Ready?")).toHaveLength(1);
  expect(send.mock.calls[1]).toEqual(send.mock.calls[0]);
  expect(screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Message Ben" }).value).toBe("");
});

it("adds a deck from the chat without leaving it", async () => {
  const user = userEvent.setup();
  const sharedId = crypto.randomUUID();
  messages = [says("", false, { set: deckOf({ sharedId }) })];
  const add = vi.spyOn(api, "addSharedSet").mockImplementation(async () => {
    messages = messages.map((message) => ({ ...message, set: deckOf({ added: true, addedBy: 1 }) }));
    return { kind: "deck", id: crypto.randomUUID() };
  });
  const { router } = open("/messages/ben");
  await user.click(await screen.findByRole("button", { name: "Add Cells to your library" }));
  expect(await screen.findByText("Added to your library")).toBeTruthy();
  expect(add).toHaveBeenCalledWith(sharedId);
  expect(router.state.location.pathname).toBe("/messages/ben");
});

it("only lets friends write", async () => {
  canWrite = false;
  open("/messages/ben");
  expect(await screen.findByText("You can only message friends.")).toBeTruthy();
  expect(within(screen.getByRole("log")).getByText("Hi Ana!")).toBeTruthy();
  expect(screen.queryByRole("textbox")).toBeNull();
});

it("opens a chat and shares a deck over the page the student is on", async () => {
  const user = userEvent.setup();
  const deck = { id: crypto.randomUUID(), title: "Cells", status: "ready", cardCount: 3 } as Deck;
  vi.spyOn(api, "listQuizzes").mockResolvedValue([]);
  vi.spyOn(api, "listDecks").mockResolvedValue([deck, { ...deck, id: crypto.randomUUID(), title: "Unfinished", status: "processing" }]);
  const share = vi.spyOn(api, "share").mockResolvedValue(null);
  const { router } = open("/friends");
  await user.click(await screen.findByRole("button", { name: "Message Ben" }));
  const chat = within(await screen.findByRole("dialog", { name: "Messages" }));
  expect(await chat.findByText("Hi Ana!")).toBeTruthy();
  await user.click(chat.getByRole("button", { name: "Add to your message" }));
  await user.click(await screen.findByRole("menuitem", { name: "Quiz or deck" }));
  const library = within(await screen.findByRole("dialog", { name: "Share with Ben" }));
  expect(await library.findByText("3 cards")).toBeTruthy();
  expect(library.queryByText("Unfinished")).toBeNull();
  await user.click(library.getByRole("button", { name: "Send Cells" }));
  expect(await library.findByRole("button", { name: "Sent Cells" })).toBeTruthy();
  expect(share).toHaveBeenCalledWith({ to: { username: "ben" }, item: { type: "deck", id: deck.id } });
  expect(router.state.location.pathname).toBe("/friends");
});

it("puts Bud's faces on messages, and takes the student's own back", async () => {
  const user = userEvent.setup();
  messages = [says("I passed!", false, { reactions: [{ face: "love", count: 2, mine: true }] }), says("Oops", true)];
  const [theirs, own] = messages.map(({ id }) => id);
  const react = vi.spyOn(api, "reactTo").mockResolvedValue(null);
  const remove = vi.spyOn(api, "deleteDirectMessage").mockImplementation(async () => {
    messages = messages.map((message) => (message.id === own ? { ...message, text: "", deleted: true } : message));
    return null;
  });
  open("/messages/ben");
  await user.click(await screen.findByRole("button", { name: "Love it, 2" }));
  expect(react).toHaveBeenLastCalledWith(theirs, null);
  await user.click(screen.getByRole("button", { name: "Options for Ben's message" }));
  await user.click(await screen.findByRole("menuitem", { name: "Wow" }));
  expect(react).toHaveBeenLastCalledWith(theirs, "wow");

  await user.click(screen.getByRole("button", { name: "Options for your message" }));
  await user.click(await screen.findByRole("menuitem", { name: "Delete for everyone" }));
  expect(remove).not.toHaveBeenCalled();
  await user.click(await screen.findByRole("button", { name: "Delete" }));
  expect(await within(screen.getByRole("log")).findByText("Message deleted")).toBeTruthy();
  expect(remove.mock.calls[0]?.[0]).toBe(own);
});

it("reports a message, and offers to block who sent it", async () => {
  const user = userEvent.setup();
  const report = vi.spyOn(api, "sendReport").mockResolvedValue(null);
  const block = vi.spyOn(api, "blockPerson").mockResolvedValue(null);
  open("/messages/ben");
  await user.click(await screen.findByRole("button", { name: "Options for Ben's message" }));
  await user.click(await screen.findByRole("menuitem", { name: "Report" }));
  const window = within(await screen.findByRole("dialog", { name: "Report this message" }));
  expect(window.getByRole<HTMLButtonElement>("button", { name: "Send report" }).disabled).toBe(true);
  await user.click(window.getByRole("radio", { name: "Spam" }));
  await user.click(window.getByRole("button", { name: "Send report" }));
  await user.click(await window.findByRole("button", { name: "Block Ben" }));
  expect(await window.findByText(/You blocked Ben/)).toBeTruthy();
  expect(report).toHaveBeenCalledWith({ username: "ben", messageId: messages[0]?.id, reason: "spam", note: "" });
  expect(block.mock.calls[0]?.[0]).toBe("ben");
});

it("shows who is typing until their message comes, and what was seen", async () => {
  const user = userEvent.setup();
  messages = [says("First", true, { seenBy: 1 }), says("Second", true, { seenBy: 1 }), says("Third", true)];
  const { queryClient } = open("/messages/ben");
  const log = within(await screen.findByRole("log"));
  expect(log.getAllByText(/Seen/)).toHaveLength(1);
  expect(log.getByText(/Seen/).closest("li")?.textContent).toContain("Second");
  await user.type(screen.getByRole("textbox", { name: "Message Ben" }), "Hey");
  expect(api.sayTyping).toHaveBeenCalledTimes(1);

  act(() => showTyping({ username: "cy", name: "Cy", groupId: null }));
  expect(screen.queryByText("Typing…")).toBeNull();
  act(() => showTyping({ username: "ben", name: "Ben", groupId: null }));
  expect(screen.getByText("Typing…")).toBeTruthy();
  messages = [...messages, says("Here I am")];
  await queryClient.invalidateQueries({ queryKey: ["messages"] });
  await waitFor(() => expect(screen.queryByText("Typing…")).toBeNull());
});

it("takes on a friend's result, and folds long answers of the tutor", async () => {
  const user = userEvent.setup();
  const sharedId = crypto.randomUUID();
  const quizId = crypto.randomUUID();
  messages = [
    says("", false, { set: deckOf({ kind: "quiz", score: 80, sharedId }) }),
    says("", false, { extra: { type: "answer", question: "What is a cell?", text: "A cell is small. ".repeat(40) } }),
    says("", false, { extra: { type: "achievement", key: "first_quiz" } }),
  ];
  vi.spyOn(api, "addSharedSet").mockResolvedValue({ kind: "quiz", id: quizId });
  const { router } = open("/messages/ben");
  expect(await screen.findByText("First steps")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Show all" }));
  expect(screen.getByRole("button", { name: "Show less" })).toBeTruthy();
  expect(screen.getByText("80%")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Take Cells" }));
  await waitFor(() => expect(router.state.location.pathname).toBe(`/quizzes/${quizId}`));
});

it("makes a group, and shows its chat, ranking, decks and members", async () => {
  const user = userEvent.setup();
  const id = crypto.randomUUID();
  const sentId = crypto.randomUUID();
  const group = { id, name: "Biology" };
  const create = vi.spyOn(api, "createGroup").mockResolvedValue({ id });
  vi.spyOn(api, "getGroup").mockResolvedValue({ ...group, isOwner: true, members: [{ ...ana, isMe: true, isOwner: true }, { ...ben, isMe: false, isOwner: false }] });
  vi.spyOn(api, "getGroupRanking").mockResolvedValue([{ ...ben, xp: 40, place: 1, isMe: false }, { ...ana, xp: 0, place: 2, isMe: true }]);
  const goal = { week: "2026-12-28", target: 500, xp: 500, mine: 190, canCollect: true, collected: false };
  const collect = vi.spyOn(api, "collectGroupGoal").mockResolvedValue(null);
  const setGoal = vi.spyOn(api, "setGroupGoal").mockResolvedValue(null);
  vi.spyOn(api, "getGroupGoal").mockResolvedValue({ thisWeek: goal, lastWeek: null });
  vi.spyOn(api, "listGroupSets").mockResolvedValue([says("", false, { id: sentId, set: deckOf({ canAdd: true }) })]);
  vi.mocked(api.getDirectChat).mockResolvedValue({ person: null, group, canWrite: true, muted, messages: [says("Hi all"), says("Hello", true, { seenBy: 1 })], earlier: null, later: null, pinned: [] });
  const add = vi.spyOn(api, "addSentSet").mockResolvedValue({ kind: "deck", id: crypto.randomUUID() });
  const leave = vi.spyOn(api, "removeFromGroup").mockResolvedValue(null);
  const { router } = open("/messages");
  await user.click(await screen.findByRole("button", { name: "New group" }));
  const maker = within(await screen.findByRole("dialog", { name: "New study group" }));
  await user.type(await maker.findByRole("textbox", { name: "Name" }), "Biology");
  await user.click(maker.getByRole("checkbox", { name: /Ben/ }));
  await user.click(maker.getByRole("button", { name: "Make group" }));
  await waitFor(() => expect(router.state.location.pathname).toBe(`/messages/group/${id}`));
  expect(create.mock.calls[0]?.[0]).toEqual({ name: "Biology", usernames: ["ben"] });

  const chat = within(await screen.findByRole("region", { name: "Messages in Biology" }));
  expect(chat.getByRole("log").textContent).toContain("Ben: Hi all");
  expect(chat.getByText(/Seen by 1/)).toBeTruthy();
  await user.click(chat.getByRole("button", { name: "Open details of Biology" }));
  const details = within(await screen.findByRole("dialog", { name: "Biology" }));
  expect(await details.findByText("40 XP")).toBeTruthy();
  expect(chat.getByText("50 coins to collect")).toBeTruthy();
  await user.click(await details.findByRole("button", { name: "Collect 50 coins" }));
  expect(collect).toHaveBeenCalledWith(id, goal.week, expect.any(String));
  await pick(user, details.getByRole("combobox", { name: "Goal of the group" }), "1,000 XP");
  expect(setGoal).toHaveBeenCalledWith(id, { target: 1000, timeZone: expect.any(String) });
  await user.click(await details.findByRole("button", { name: "Add Cells to your library" }));
  expect(add).toHaveBeenCalledWith(sentId);
  expect(details.getByRole("button", { name: "Remove Ben" })).toBeTruthy();
  await user.click(details.getByRole("button", { name: "Leave" }));
  await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Leave" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/messages"));
  expect(leave).toHaveBeenCalledWith(id, "ana");
});

it("shows reports to moderators only", async () => {
  const user = userEvent.setup();
  vi.mocked(api.getReportAccess).mockResolvedValue({ isModerator: true, open: 1 });
  const report = { id: crypto.randomUUID(), about: ben, from: cy, reason: "spam", note: "Every day", message: "Buy this", picture: true, done: false, createdAt: now() } as const;
  const list = vi.spyOn(api, "listReports").mockResolvedValue([report]);
  const finish = vi.spyOn(api, "setReportDone").mockResolvedValue(null);
  open("/messages");
  await user.click(await screen.findByRole("link", { name: /Reports.*1 open/ }));
  expect(await screen.findByText("Buy this")).toBeTruthy();
  expect(screen.getByRole<HTMLImageElement>("img", { name: /reported picture/ }).src).toContain(`/api/reports/${report.id}/picture`);
  list.mockResolvedValue([]);
  await user.click(screen.getByRole("button", { name: "Mark as done" }));
  expect(await screen.findByText(/That's good news/)).toBeTruthy();
  expect(finish).toHaveBeenCalledWith(report.id, true);

  cleanup();
  list.mockRejectedValue(new ApiError(404, "not_found", "Not found."));
  vi.mocked(api.getReportAccess).mockResolvedValue({ isModerator: false, open: 0 });
  open("/reports");
  expect(await screen.findByText("This page isn't available")).toBeTruthy();
  expect(screen.queryByRole("link", { name: /Reports/ })).toBeNull();
});

it("answers one message, and keeps showing which", async () => {
  const user = userEvent.setup();
  messages = [says("Which chapter?"), says("And when?")];
  const send = vi.spyOn(api, "sendDirectMessage").mockImplementation(async (_to, { id, text, replyTo }) => {
    const answered = messages.find((message) => message.id === replyTo);
    messages = [...messages, { ...says(text, true), id, replyTo: answered ? { ...answered, from: "Ben", extra: null, picture: false } : null }];
    return null;
  });
  open("/messages/ben");
  await user.click((await screen.findAllByRole("button", { name: "Options for Ben's message" }))[0] as HTMLElement);
  await user.click(await screen.findByRole("menuitem", { name: "Reply" }));
  const box = screen.getByRole("textbox", { name: "Message Ben" });
  await waitFor(() => expect(document.activeElement).toBe(box));
  expect(screen.getByRole("button", { name: "Don't reply to this" })).toBeTruthy();
  // Drafts are kept from chat to chat, so one may still be there.
  await user.clear(box);
  await user.type(box, "Seven{Enter}");
  expect(send.mock.calls[0]?.[1]).toMatchObject({ text: "Seven", replyTo: messages[0]?.id });
  const quote = await screen.findByRole("button", { name: "Go to the message of Ben: Which chapter?" });
  expect(screen.queryByRole("button", { name: "Don't reply to this" })).toBeNull();
  const scroll = vi.fn();
  Element.prototype.scrollIntoView = scroll;
  await user.click(quote);
  expect(scroll).toHaveBeenCalled();
  expect(document.activeElement?.textContent).toContain("Which chapter?");
});

it("sends a picture without words, and refuses other files", async () => {
  const user = userEvent.setup({ applyAccept: false });
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:picture", revokeObjectURL: vi.fn() }));
  const sendPicture = vi.spyOn(api, "sendPicture").mockImplementation(async (_to, _file, { id }) => {
    messages = [...messages, { ...says("", true), id, picture: { width: 800, height: 400 } }];
    return null;
  });
  open("/messages/ben");
  const input = await screen.findByLabelText("Picture to send");
  await user.upload(input, new File(["x"], "notes.pdf", { type: "application/pdf" }));
  expect(screen.getByRole("alert").textContent).toContain("Choose a picture");
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Send" }).disabled).toBe(true);
  const file = new File(["x"], "notes.png", { type: "image/png" });
  await user.upload(input, file);
  expect(screen.queryByRole("alert")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Send" }));
  expect(sendPicture).toHaveBeenCalledWith({ username: "ben" }, file, expect.objectContaining({ text: "", replyTo: null }));
  await user.click(await screen.findByRole("button", { name: "Picture from you" }));
  expect(await screen.findByRole("dialog", { name: "Picture from you" })).toBeTruthy();
});

it("keeps a muted chat out of the number in the sidebar", async () => {
  const user = userEvent.setup();
  vi.mocked(api.readDirectChat).mockRejectedValue(new Error("offline"));
  const mute = vi.spyOn(api, "muteChat").mockImplementation(async (_to, next) => {
    muted = next;
    return null;
  });
  open("/messages/ben");
  expect((await screen.findAllByRole("link", { name: /Messages.*1 unread/ })).length).toBeGreaterThan(0);
  await user.click(await screen.findByRole("button", { name: "Mute Ben" }));
  await waitFor(() => expect(screen.queryByRole("link", { name: /Messages.*unread/ })).toBeNull());
  expect(mute).toHaveBeenCalledWith({ username: "ben" }, true);
  const row = within(screen.getByRole("list", { name: "Chats" })).getByRole("link");
  expect(row.textContent).toContain("(muted)");
  expect(row.textContent).toContain("1 unread");
  expect(screen.getByRole("button", { name: "Mute Ben" }).getAttribute("aria-pressed")).toBe("true");
});

it("asks Bud in a group and shows the answer as Bud's", async () => {
  const user = userEvent.setup();
  const group = { id: crypto.randomUUID(), name: "Biology" };
  vi.spyOn(api, "getGroupGoal").mockResolvedValue({ thisWeek: null, lastWeek: null });
  vi.mocked(api.getDirectChat).mockImplementation(async () => ({ person: null, group, canWrite: true, muted, messages, earlier: null, later: null, pinned: [] }));
  const send = vi.spyOn(api, "sendDirectMessage").mockImplementation(async (_to, { id, text }) => {
    messages = [...messages, { ...says(text, true), id }, { ...says(""), from: ana, bud: "thinking", canDelete: true }];
    return null;
  });
  const { queryClient } = open(`/messages/group/${group.id}`);
  await user.click(await screen.findByRole("button", { name: "Add to your message" }));
  await user.click(await screen.findByRole("menuitem", { name: "Ask Bud for everyone" }));
  await waitFor(() => expect(screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Message Biology" }).value).toBe("@Bud "));
  await user.type(screen.getByRole("textbox", { name: "Message Biology" }), "what is a cell?{Enter}");
  expect(send.mock.calls[0]?.[1].text).toBe("@Bud what is a cell?");
  const log = within(screen.getByRole("log"));
  expect(await log.findByText("Bud is thinking…")).toBeTruthy();
  messages = messages.map((message) => (message.bud ? { ...message, bud: "done", text: "The **smallest** living thing." } : message));
  await queryClient.invalidateQueries({ queryKey: ["messages"] });
  expect((await log.findByText("smallest")).tagName).toBe("STRONG");
  await user.click(log.getByRole("button", { name: "Options for Bud's message" }));
  expect(await screen.findByRole("menuitem", { name: "Delete for everyone" })).toBeTruthy();
  expect(screen.queryByRole("menuitem", { name: "Report" })).toBeNull();
});
