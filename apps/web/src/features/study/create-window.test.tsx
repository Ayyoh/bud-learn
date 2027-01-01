import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { routeTree } from "@/routeTree.gen";

const topicId = "0190a0b0-0000-7000-8000-000000000001";

beforeEach(() => {
  vi.stubGlobal("scrollTo", vi.fn());
  vi.spyOn(api, "getCurrentUser").mockResolvedValue({ id: "1", name: "Ana", email: "a@b.c", createdAt: "2026-01-01T00:00:00.000Z" });
  for (const list of ["listConversations", "listDocuments", "listQuizzes", "listDecks", "listWeakTopics", "listDrawings", "listReminders"] as const) {
    vi.spyOn(api, list).mockResolvedValue([]);
  }
  vi.spyOn(api, "listSubjects").mockResolvedValue([]);
});
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function open(path: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createRouter({ routeTree, context: { queryClient }, history: createMemoryHistory({ initialEntries: [path] }) });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

it.each([
  ["/quizzes", "New quiz"],
  ["/flashcards", "New deck"],
])("makes sets on %s in a window that stays open until it is closed", async (path, title) => {
  const user = userEvent.setup();
  open(path);
  const button = await screen.findByRole("button", { name: title });
  await user.click(button);
  const dialog = screen.getByRole("dialog", { name: title });
  await user.click(within(dialog).getByRole("radio", { name: "Write my own" }));
  await user.type(await within(dialog).findByLabelText("Title"), "Capitals");
  // The page around it still works, and using it keeps the form.
  await user.click(screen.getByRole("heading", { level: 1 }));
  expect(screen.getByRole("dialog", { name: title })).toBeTruthy();

  await user.click(within(dialog).getByRole("button", { name: `Close ${title.toLowerCase()}` }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(document.activeElement).toBe(button);
  await user.click(button);
  expect((await screen.findByLabelText<HTMLInputElement>("Title")).value).toBe("Capitals");
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("opens from a link, and closing it clears the link's choices", async () => {
  const user = userEvent.setup();
  const router = open(`/quizzes?topic=${topicId}&focus=fractions`);
  expect((await screen.findByLabelText<HTMLInputElement>("Focus (optional)")).value).toBe("fractions");
  await user.click(screen.getByRole("button", { name: "Close new quiz" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(router.state.location.search).toEqual({});
});
