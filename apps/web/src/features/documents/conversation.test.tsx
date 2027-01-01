import type { ConversationDetail } from "@budlearn/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { DocumentConversation } from "./conversation";

const documentId = crypto.randomUUID();
const fetchMock = vi.fn<typeof fetch>();
const slide = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock.mockReset());
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  Element.prototype.animate = slide.mockReset();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function Page() {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAsking(true)}>
        Ask about this
      </button>
      <DocumentConversation
        documentId={documentId}
        asking={asking}
        onAsked={() => setAsking(false)}
        onDismiss={() => setAsking(false)}
      />
    </>
  );
}
function renderPage(saved: ConversationDetail | null) {
  vi.spyOn(api, "getDocumentConversation").mockResolvedValue(saved);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Page />
    </QueryClientProvider>,
  );
}
const ask = () => userEvent.click(screen.getByRole("button", { name: "Ask about this" }));
const input = () => screen.queryByLabelText("Message your tutor");

it("floats an input that can be dismissed without starting anything", async () => {
  renderPage(null);
  await ask();
  await screen.findByRole("dialog", { name: "Ask about this document" });
  expect(document.activeElement).toBe(input());
  await userEvent.keyboard("{Escape}");
  expect(input()).toBeNull();
  await ask();
  await userEvent.click(await screen.findByRole("dialog"));
  expect(input()).toBeNull();
  expect(screen.queryByText("Conversation")).toBeNull();
  expect(fetchMock).not.toHaveBeenCalled();
});

it("docks the same input when the first message starts the conversation", async () => {
  const chunks = [
    { type: "start", messageId: crypto.randomUUID() },
    { type: "text-start", id: "t" },
    { type: "text-delta", id: "t", delta: "It is 421." },
    { type: "text-end", id: "t" },
    { type: "finish" },
  ];
  const body = chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join("");
  fetchMock.mockResolvedValue(new Response(`${body}data: [DONE]\n\n`, { headers: { "Content-Type": "text/event-stream" } }));
  renderPage(null);
  await ask();
  await screen.findByRole("dialog");
  const floating = input();
  await userEvent.keyboard("What is 236 + 185?{Enter}");

  await screen.findByText("It is 421.");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(input()).toBe(floating);
  expect(document.activeElement).toBe(floating);
  // The input glides and the dimming fades.
  expect(slide).toHaveBeenCalledTimes(2);
  expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toMatchObject({ documentId, text: "What is 236 + 185?" });
});

it("shows the saved conversation without jumping to it, and can delete it", async () => {
  const id = crypto.randomUUID();
  renderPage({
    id,
    title: "How to add",
    topic: null,
    document: { id: documentId, name: "Math.png" },
    updatedAt: "2026-01-01T00:00:00.000Z",
    messages: [
      { id: crypto.randomUUID(), role: "user", content: "How do I add?", sources: [] },
      { id: crypto.randomUUID(), role: "assistant", content: "Line up the digits.", sources: [] },
    ],
  });
  await screen.findByText("Line up the digits.");
  expect(window.scrollTo).not.toHaveBeenCalled();
  await ask();
  expect(document.activeElement).toBe(input());
  expect(screen.queryByRole("dialog")).toBeNull();

  const remove = vi.spyOn(api, "deleteConversation").mockResolvedValue(null);
  await userEvent.click(screen.getByRole("button", { name: "Delete conversation" }));
  await userEvent.click(screen.getByRole("button", { name: "Delete" }));
  await waitFor(() => expect(screen.queryByText("Line up the digits.")).toBeNull());
  expect(remove).toHaveBeenCalledWith(id);
  expect(input()).toBeNull();
});
