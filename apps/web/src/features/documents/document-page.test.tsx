import type { Document } from "@budlearn/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { routeTree } from "@/routeTree.gen";

const reading: Document = {
  id: "0190a0b0-0000-7000-8000-000000000001",
  name: "capitals.txt",
  size: 60,
  status: "processing",
  error: null,
  pageCount: null,
  createdAt: "2026-01-01T00:00:00.000Z",
};

beforeEach(() => {
  vi.stubGlobal("scrollTo", vi.fn());
  vi.spyOn(api, "getCurrentUser").mockResolvedValue({ id: "1", name: "Ana", email: "a@b.c", createdAt: "2026-01-01T00:00:00.000Z" });
  for (const list of ["listConversations", "listSubjects", "listQuizzes", "listDecks", "listWeakTopics", "listDrawings", "listReminders"] as const) {
    vi.spyOn(api, list).mockResolvedValue([]);
  }
  vi.spyOn(api, "getDocumentConversation").mockResolvedValue(null);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it.each([
  ["Quiz me", "New quiz"],
  ["Make flashcards", "New deck"],
])("chooses a document read a moment ago after %s", async (link, title) => {
  // The list was last loaded while the document was still being read, and loading it again is slow.
  vi.spyOn(api, "listDocuments").mockResolvedValueOnce([reading]).mockReturnValue(new Promise(() => {}));
  vi.spyOn(api, "getDocument").mockResolvedValue({
    ...reading,
    status: "ready",
    guide: { status: "none", content: "", coverage: null, error: null },
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createRouter({ routeTree, context: { queryClient }, history: createMemoryHistory({ initialEntries: ["/documents"] }) });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  const user = userEvent.setup();
  await user.click(await screen.findByRole("link", { name: /capitals\.txt/ }));
  await user.click(await screen.findByRole("link", { name: link }));
  await screen.findByRole("dialog", { name: title });
  const source = await screen.findByLabelText<HTMLSelectElement>("What to study");
  expect(source.selectedOptions[0]?.text).toBe("capitals.txt");
});
