import type { Plan, PlanTask, Progress } from "@budlearn/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { routeTree } from "@/routeTree.gen";

const topic = { id: "0b0e7a52-3c0c-4c55-9a0e-6d1f7f7f0001", name: "Algebra", subjectName: "Math" };
const task = (id: string, extra: Partial<PlanTask> = {}): PlanTask =>
  ({ id, date: "2026-06-01", activity: "quiz", focus: `focus ${id}`, reason: "Not tested yet", minutes: 15, topic, done: false, ...extra });
const plan = (extra: Partial<Plan> = {}): Plan => ({
  settings: { goal: "Pass algebra", minutesPerDay: 30, weekdays: [1, 2] },
  today: "2026-06-01",
  tasks: [task("a"), task("b", { date: "2026-06-02", activity: "review", topic: null })],
  outdated: null,
  ...extra,
});


beforeEach(() => {
  vi.stubGlobal("scrollTo", vi.fn());
  vi.spyOn(api, "getCurrentUser").mockResolvedValue({ id: "1", name: "Ana", email: "a@b.c", createdAt: "2026-01-01T00:00:00.000Z" });
  for (const list of ["listConversations", "listSubjects", "listQuizzes", "listDecks", "listWeakTopics", "listDrawings"] as const) {
    vi.spyOn(api, list).mockResolvedValue([]);
  }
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
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  );
}

it("makes a first plan and shows the week", async () => {
  vi.spyOn(api, "getPlan").mockResolvedValue(null);
  const make = vi.spyOn(api, "makePlan").mockRejectedValueOnce(new Error("Too busy.")).mockResolvedValue(plan());
  const user = userEvent.setup();
  open("/planner");
  await user.type(await screen.findByLabelText("What are you working toward?"), "Pass algebra");
  for (const day of ["Mon", "Tue", "Wed", "Thu", "Fri"]) await user.click(screen.getByRole("checkbox", { name: day }));
  await user.click(screen.getByRole("button", { name: "Make my plan" }));
  expect(screen.getByRole("alert").textContent).toBe("Choose at least one day.");
  expect(make).not.toHaveBeenCalled();

  await user.click(screen.getByRole("checkbox", { name: "Mon" }));
  await user.click(screen.getByRole("radio", { name: "45 min" }));
  await user.click(screen.getByRole("button", { name: "Make my plan" }));
  expect((await screen.findByText("Too busy.")).getAttribute("role")).toBe("alert");
  await user.click(screen.getByRole("button", { name: "Make my plan" }));
  await screen.findByRole("heading", { name: "Today" });
  expect(make.mock.calls[1]?.[0]).toMatchObject({ goal: "Pass algebra", minutesPerDay: 45, weekdays: [1] });
  const start = screen.getByRole("link", { name: "Start Quiz: focus a" });
  expect(start.getAttribute("href")).toContain(topic.id);
  expect(screen.getByRole("link", { name: "Start Review: focus b" }).getAttribute("href")).toBe("/flashcards/review");
});

it("ticks steps off, taking the tick back if it can't be saved, and offers an update", async () => {
  vi.spyOn(api, "getPlan").mockResolvedValue(plan({ outdated: "progress" }));
  const tick = vi.spyOn(api, "setTaskDone").mockRejectedValueOnce(new Error("offline")).mockResolvedValue(null);
  const make = vi.spyOn(api, "makePlan").mockResolvedValue(plan({ tasks: [task("new")] }));
  const user = userEvent.setup();
  open("/planner");
  const box = await screen.findByRole<HTMLInputElement>("checkbox", { name: /focus a/ });
  await user.click(box);
  await screen.findByRole("alert");
  expect(box.checked).toBe(false);
  await user.click(box);
  await waitFor(() => expect(tick).toHaveBeenLastCalledWith("a", true));
  expect(box.checked).toBe(true);

  await user.click(screen.getByRole("button", { name: "Update plan" }));
  await screen.findByRole("checkbox", { name: /focus new/ });
  expect(make.mock.calls[0]?.[0]).toMatchObject(plan().settings);
  expect(screen.queryByRole("button", { name: "Update plan" })).toBeNull();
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
