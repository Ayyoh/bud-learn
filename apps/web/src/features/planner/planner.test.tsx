import { addDays, type Calendar, type Note, type PlanTask, type Progress, SCHEDULE_COLORS, type Schedule } from "@budlearn/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { formatDay, localToday } from "@/lib/days";
import { routeTree } from "@/routeTree.gen";
import { scheduleColor } from "./colors";

const topic = { id: "0b0e7a52-3c0c-4c55-9a0e-6d1f7f7f0001", name: "Algebra", subjectName: "Math" };
const today = localToday();
// Two days that share a month's page with today, whatever the date.
const [first, last] = [today, addDays(today, 1)];
const task = (id: string, extra: Partial<PlanTask> = {}): PlanTask => ({
  id,
  scheduleId: "s1",
  date: today,
  time: null,
  activity: "quiz",
  focus: `focus ${id}`,
  reason: "Not tested yet",
  minutes: 15,
  topic,
  done: false,
  ...extra,
});
const schedule = (extra: Partial<Schedule> = {}): Schedule => ({
  id: "s1",
  title: "Exam prep",
  startDate: first,
  endDate: last,
  color: 0,
  request: { goal: "", minutesPerDay: 30 },
  taskCount: 2,
  doneCount: 0,
  outdated: null,
  ...extra,
});
const note = (id: string, extra: Partial<Note> = {}): Note =>
  ({ id, date: today, text: `note ${id}`, time: null, dismissed: false, ...extra });
const calendar = (extra: Partial<Calendar> = {}): Calendar => ({ schedules: [], tasks: [], notes: [], ...extra });

/** jsdom has no pointer events. */
class PointerEventStub extends MouseEvent {
  readonly isPrimary = true;
}

beforeEach(() => {
  vi.stubGlobal("PointerEvent", PointerEventStub);
  vi.stubGlobal("scrollTo", vi.fn());
  Element.prototype.scrollIntoView = vi.fn();
  vi.spyOn(api, "getCurrentUser").mockResolvedValue({ id: "1", name: "Ana", email: "a@b.c", createdAt: "2026-01-01T00:00:00.000Z" });
  for (const list of ["listConversations", "listSubjects", "listQuizzes", "listDecks", "listWeakTopics", "listDrawings", "listReminders"] as const) {
    vi.spyOn(api, list).mockResolvedValue([]);
  }
});
afterEach(() => {
  vi.useRealTimers();
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function open(path: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createRouter({ routeTree, context: { queryClient }, history: createMemoryHistory({ initialEntries: [path] }) });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  );
}

const dayButton = (date: string) =>
  screen.getByRole("button", { name: new RegExp(`^${formatDay(date, { weekday: "long", month: "long", day: "numeric" })}\\b`) });
const picked = () => [
  screen.getByLabelText<HTMLInputElement>("First day").value,
  screen.getByLabelText<HTMLInputElement>("Last day").value,
];

it("turns on drag mode after a day is held for 2 seconds, then plans the dragged days", async () => {
  const load = vi.spyOn(api, "getCalendar").mockResolvedValue(calendar());
  const create = vi.spyOn(api, "createSchedule").mockRejectedValueOnce(new Error("Too busy.")).mockResolvedValue({ id: "s1" });
  // Nothing has a position here, so the test says which day is under the pointer.
  let under = first;
  document.elementFromPoint = () => dayButton(under);
  const user = userEvent.setup();
  open("/planner");
  await screen.findByRole("heading", { name: "Planner" });

  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const press = (date: string) => fireEvent.pointerDown(dayButton(date), { button: 0 });
  const isPicking = () => screen.queryByRole("form", { name: "New schedule" }) !== null;
  press(first);
  await act(() => vi.advanceTimersByTimeAsync(1900));
  fireEvent.pointerUp(window);
  await act(() => vi.advanceTimersByTimeAsync(500));
  expect(isPicking()).toBe(false);
  press(first);
  fireEvent.pointerMove(window, { clientX: 50 });
  await act(() => vi.advanceTimersByTimeAsync(2500));
  expect(isPicking()).toBe(false);

  press(first);
  await act(() => vi.advanceTimersByTimeAsync(2000));
  expect(picked()).toEqual([first, first]);
  under = last;
  fireEvent.pointerMove(window, { clientX: 80 });
  fireEvent.pointerUp(window);
  vi.useRealTimers();
  expect(picked()).toEqual([first, last]);
  // Still in drag mode, so another drag starts at once and works backwards too.
  press(last);
  under = first;
  fireEvent.pointerMove(window, { clientX: 10 });
  fireEvent.pointerUp(window);
  expect(picked()).toEqual([first, last]);

  await user.type(screen.getByLabelText("What are you working toward?"), "Pass algebra");
  await user.click(screen.getByRole("radio", { name: "45 min" }));
  await user.click(screen.getByRole("button", { name: "Plan with AI" }));
  expect((await screen.findByText("Too busy.")).getAttribute("role")).toBe("alert");
  load.mockResolvedValue(calendar({ schedules: [schedule()], tasks: [task("a")] }));
  await user.click(screen.getByRole("button", { name: "Plan with AI" }));
  await screen.findByRole("checkbox", { name: /focus a/ });
  expect(create.mock.calls[1]?.[0]).toMatchObject({ by: "ai", startDate: first, endDate: last, goal: "Pass algebra", minutesPerDay: 45 });
  expect(isPicking()).toBe(false);
  expect(screen.getByRole("link", { name: "Start Quiz: focus a" }).getAttribute("href")).toContain(topic.id);
});

it("lets the student plan their own schedule, and leaves drag mode with Escape", async () => {
  vi.spyOn(api, "getCalendar").mockResolvedValue(calendar());
  const create = vi.spyOn(api, "createSchedule").mockResolvedValue({ id: "s1" });
  const user = userEvent.setup();
  open("/planner");
  await user.click(await screen.findByRole("button", { name: "New schedule" }));
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("form")).toBeNull();

  await user.click(screen.getByRole("button", { name: "Plan this day" }));
  await user.click(screen.getByRole("radio", { name: "Plan it myself" }));
  await user.type(screen.getByLabelText("Title"), "My week");
  await user.click(screen.getByRole("button", { name: "Add step" }));
  await user.click(screen.getByRole("button", { name: "Save schedule" }));
  expect(screen.getByRole("alert").textContent).toBe("Step 1: Say what to study.");
  await user.type(screen.getByLabelText("What to study"), "Read chapter 3");
  fireEvent.change(screen.getByLabelText("Time (optional)"), { target: { value: "15:30" } });
  await user.click(screen.getByRole("button", { name: "Save schedule" }));
  await waitFor(() => expect(screen.queryByRole("form")).toBeNull());
  expect(create.mock.calls[0]?.[0]).toEqual({
    by: "own",
    title: "My week",
    startDate: today,
    endDate: today,
    tasks: [{ date: today, time: "15:30", activity: "study", focus: "Read chapter 3", minutes: 30, topicId: null }],
  });
});

it("changes steps on a day, taking a tick back if it can't be saved", async () => {
  const data = calendar({ schedules: [schedule({ outdated: "progress" })], tasks: [task("a"), task("b", { activity: "study", topic: null })] });
  vi.spyOn(api, "getCalendar").mockResolvedValue(data);
  vi.spyOn(api, "setTaskDone").mockRejectedValue(new Error("offline"));
  const edit = vi.spyOn(api, "editTask").mockResolvedValue({ id: "a" });
  const replan = vi.spyOn(api, "replanSchedule").mockResolvedValue({ id: "s1" });
  const remove = vi.spyOn(api, "deleteSchedule").mockResolvedValue(null);
  const user = userEvent.setup();
  open("/planner");
  const box = await screen.findByRole<HTMLInputElement>("checkbox", { name: /focus a/ });
  await user.click(box);
  await screen.findByRole("alert");
  expect(box.checked).toBe(false);
  expect(screen.queryByRole("link", { name: "Start focus b" })).toBeNull();

  await user.click(screen.getByRole("button", { name: "Edit Quiz: focus a" }));
  const focus = screen.getByLabelText("What to study");
  await user.clear(focus);
  await user.type(focus, "Fractions");
  await user.click(screen.getByRole("button", { name: "Save step" }));
  await waitFor(() => expect(edit).toHaveBeenCalledWith("a", expect.objectContaining({ focus: "Fractions", date: today })));

  await user.click(screen.getByRole("button", { name: "Update" }));
  await waitFor(() => expect(replan).toHaveBeenCalled());
  await user.click(screen.getByRole("button", { name: "Delete Exam prep" }));
  await user.click(await screen.findByRole("button", { name: "Delete" }));
  await waitFor(() => expect(remove).toHaveBeenCalledWith("s1"));
});

it("sticks notes to days and shows reminders once their time comes", async () => {
  vi.spyOn(api, "getCalendar").mockResolvedValue(calendar({ notes: [note("a")] }));
  vi.spyOn(api, "listReminders").mockResolvedValue([
    note("due", { time: "00:00" }),
    note("later", { date: addDays(today, 1), time: "09:00" }),
  ]);
  const create = vi.spyOn(api, "createNote").mockResolvedValue(null);
  const dismiss = vi.spyOn(api, "dismissReminder").mockResolvedValue(null);
  const user = userEvent.setup();
  open("/planner");
  await screen.findByRole("button", { name: "Edit note: note a" });
  expect(await screen.findByText("note due")).toBeTruthy();
  expect(screen.queryByText("note later")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Got it" }));
  await waitFor(() => expect(dismiss.mock.calls[0]?.[0]).toBe("due"));

  await user.click(screen.getByRole("button", { name: "Add note" }));
  await user.type(screen.getByLabelText("Note"), "Bring calculator");
  fireEvent.change(screen.getByLabelText("Remind me at (optional)"), { target: { value: "08:00" } });
  await user.click(screen.getByRole("button", { name: "Save note" }));
  await waitFor(() => expect(create.mock.calls[0]?.[0]).toEqual({ date: today, text: "Bring calculator", time: "08:00" }));
});

it("has a different color for as many schedules as the server hands out", () => {
  const colors = Array.from({ length: SCHEDULE_COLORS }, (_, color) => scheduleColor(color));
  expect(new Set(colors).size).toBe(SCHEDULE_COLORS);
});

it("shows mastery and what was done each day", async () => {
  const day = { answers: 0, reviews: 0, messages: 0 };
  const progress: Progress = {
    days: [
      { ...day, date: "2026-05-31" },
      { date: "2026-06-01", answers: 5, reviews: 1, messages: 0 },
    ],
    completedTasks: 2,
    topics: [
      { topic, score: 40, answered: 5, cardsReviewed: 0, concepts: ["Factoring"] },
      { topic: { ...topic, id: "0b0e7a52-3c0c-4c55-9a0e-6d1f7f7f0002", name: "Geometry" }, score: null, answered: 0, cardsReviewed: 0, concepts: [] },
    ],
    misunderstood: [{ topic, concept: "Factoring", missed: 2, answered: 3 }],
    missedCards: [],
  };
  vi.spyOn(api, "getProgress").mockResolvedValue(progress);
  const user = userEvent.setup();
  open("/progress");
  const mastery = (await screen.findByRole("link", { name: "Practice Algebra" })).closest("li") as HTMLElement;
  expect(within(mastery).getByText("40%")).toBeTruthy();
  expect(within(mastery).getByText("Needs work")).toBeTruthy();
  expect(screen.getByText("Not tested yet")).toBeTruthy();
  expect(screen.getByText("Algebra · Missed 2 of 3 times")).toBeTruthy();

  screen.getByRole("group", { name: /Study activity/ }).focus();
  await user.keyboard("{ArrowLeft}");
  expect(screen.getByText("5 questions answered, 1 card reviewed")).toBeTruthy();
  await user.keyboard("{ArrowLeft}");
  expect(screen.getByText("No study")).toBeTruthy();
});
