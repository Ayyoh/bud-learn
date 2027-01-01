import type { Conversation } from "@budlearn/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { routeTree } from "@/routeTree.gen";

const topicId = "0190a0b0-0000-7000-8000-000000000001";
const conversation: Conversation = {
  id: "0190a0b0-0000-7000-8000-000000000002",
  title: "Cells",
  topic: null,
  document: null,
  updatedAt: "2026-01-01T00:00:00.000Z",
};

beforeEach(() => {
  vi.stubGlobal("scrollTo", vi.fn());
  vi.spyOn(api, "getCurrentUser").mockResolvedValue({ id: "1", name: "Ana", email: "a@b.c", createdAt: "2026-01-01T00:00:00.000Z" });
  for (const list of ["listConversations", "listSubjects", "listDrawings", "listReminders"] as const) {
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
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

it("continues the chat a topic already has", async () => {
  vi.spyOn(api, "findTopicConversation").mockResolvedValue({ id: conversation.id });
  vi.spyOn(api, "getConversation").mockResolvedValue({
    ...conversation,
    messages: [{ id: crypto.randomUUID(), role: "user", content: "What is a cell?", sources: [] }],
  });
  const router = open(`/tutor?topic=${topicId}`);
  await screen.findByText("What is a cell?");
  expect(router.state.location.search).toEqual({ chat: conversation.id });
});

it("starts a chat when a topic has none, and continues it the next time", async () => {
  const find = vi.spyOn(api, "findTopicConversation").mockResolvedValue(null);
  vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(new Response("{}", { status: 500 })));
  const router = open(`/tutor?topic=${topicId}`);
  await userEvent.type(await screen.findByLabelText("Message your tutor"), "Teach me{Enter}");
  expect(await screen.findByText("Teach me")).toBeTruthy();
  await waitFor(() => expect(router.state.location.search).toMatchObject({ chat: expect.any(String) }));
  expect(screen.getByText("Teach me")).toBeTruthy();
  expect(find).toHaveBeenCalledOnce();

  find.mockResolvedValue({ id: conversation.id });
  vi.spyOn(api, "getConversation").mockResolvedValue({ ...conversation, messages: [] });
  await act(() => router.navigate({ to: "/tutor", search: { topic: topicId } }));
  await waitFor(() => expect(router.state.location.search).toEqual({ chat: conversation.id }));
});
