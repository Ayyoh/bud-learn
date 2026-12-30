import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { routeTree } from "@/routeTree.gen";

beforeEach(() => {
  vi.stubGlobal("scrollTo", vi.fn());
  vi.spyOn(api, "getCurrentUser").mockResolvedValue({ id: "1", name: "Ana", email: "a@b.c", createdAt: "2026-01-01T00:00:00.000Z" });
  for (const list of ["listConversations", "listSubjects", "listQuizzes", "listDocuments", "listWeakTopics", "listDrawings", "listReminders"] as const) {
    vi.spyOn(api, list).mockResolvedValue([]);
  }
});
afterEach(() => {
  cleanup();
  localStorage.clear();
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
const library = () => screen.findByRole("button", { name: "Library" });
const isMarked = (element: HTMLElement) => element.className.split(" ").includes("bg-accent");

it("opens the library's pages, and stays as the student left it", async () => {
  const user = userEvent.setup();
  const router = open("/subjects");
  const button = await library();
  const pages = document.getElementById(button.getAttribute("aria-controls") ?? "");
  expect(button.getAttribute("aria-expanded")).toBe("false");
  expect(pages?.inert || pages?.hasAttribute("inert")).toBe(true);
  expect(isMarked(button)).toBe(false);

  await user.click(button);
  expect(button.getAttribute("aria-expanded")).toBe("true");
  expect(pages?.hasAttribute("inert")).toBe(false);
  await user.click(screen.getByRole("link", { name: "Quizzes" }));
  await screen.findByRole("heading", { name: "Quizzes" });
  expect(router.state.location.pathname).toBe("/quizzes");
  // The open page is marked, so the group doesn't have to be until it is closed.
  expect(isMarked(button)).toBe(false);
  await user.click(button);
  expect(isMarked(button)).toBe(true);
  await user.click(button);

  cleanup();
  open("/documents");
  expect((await library()).getAttribute("aria-expanded")).toBe("true");
});

it("keeps chats out of the sidebar, and lists every one with its date on their own page", async () => {
  const at = (daysAgo: number) => {
    const date = new Date();
    date.setDate(date.getDate() - daysAgo);
    date.setHours(12, 0, 0, 0);
    return date.toISOString();
  };
  const old = "2024-03-05T12:00:00.000Z";
  const chats = [at(0), at(1), ...Array<string>(60).fill(old)].map((updatedAt, index) => ({
    id: `0b0e7a52-3c0c-4c55-9a0e-6d1f7f7f${String(index).padStart(4, "0")}`,
    title: `Chat ${index}`,
    topic: null,
    document: null,
    updatedAt,
  }));
  vi.spyOn(api, "listConversations").mockResolvedValue(chats);
  const router = open("/subjects");
  const sidebar = await screen.findByRole("navigation", { name: "Main" });
  expect(screen.queryByText("Chat 0")).toBeNull();
  await userEvent.click(within(sidebar).getByRole("link", { name: "Recent chats" }));
  expect(router.state.location.pathname).toBe("/chats");
  const links = await screen.findAllByRole("link", { name: /^Chat \d/ });
  expect(links).toHaveLength(62);
  expect(links[0]?.textContent).toContain("Today, ");
  expect(links[1]?.textContent).toContain("Yesterday, ");
  expect(links[2]?.textContent).toContain("2024");
  expect(links[2]?.getAttribute("href")).toContain(chats[2]?.id);
});
