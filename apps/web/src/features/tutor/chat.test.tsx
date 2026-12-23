import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Chat } from "./chat";

vi.mock("./chat-header", () => ({ ChatHeader: () => null }));

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock.mockReset());
  vi.stubGlobal("scrollTo", vi.fn());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function streamed(...chunks: object[]) {
  const body = chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join("");
  return new Response(`${body}data: [DONE]\n\n`, { headers: { "Content-Type": "text/event-stream" } });
}
const answer = (text: string) =>
  streamed(
    { type: "start", messageId: crypto.randomUUID() },
    { type: "text-start", id: "t" },
    { type: "text-delta", id: "t", delta: text },
    { type: "text-end", id: "t" },
    { type: "finish" },
  );
const refused = (status: number, message: string) =>
  new Response(JSON.stringify({ error: { code: "rate_limited", message } }), { status });
const sentBody = (call: number) => JSON.parse(String(fetchMock.mock.calls[call]?.[1]?.body));

const id = crypto.randomUUID();
function renderChat(props: Partial<Parameters<typeof Chat>[0]> = {}) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Chat id={id} initialMessages={[]} intro={<p>Intro</p>} {...props} />
    </QueryClientProvider>,
  );
}

it("sends only the new message and shows the formatted reply", async () => {
  fetchMock.mockResolvedValue(answer("Cells are **tiny**."));
  const topicId = crypto.randomUUID();
  const onStart = vi.fn();
  renderChat({ topicId, onStart });
  await userEvent.type(screen.getByLabelText("Message your tutor"), "What is a cell?{Enter}");

  expect((await screen.findByText("tiny")).tagName).toBe("STRONG");
  expect(sentBody(0)).toEqual({
    conversationId: id,
    messageId: expect.any(String),
    text: "What is a cell?",
    topicId,
  });
  expect(onStart).toHaveBeenCalledOnce();
  expect(screen.queryByText("Intro")).toBeNull();
});

it("shows why a message was refused, then retries the same message", async () => {
  fetchMock.mockResolvedValueOnce(refused(429, "You've reached today's message limit."));
  renderChat();
  await userEvent.type(screen.getByLabelText("Message your tutor"), "Hi{Enter}");
  await screen.findByText("You've reached today's message limit.");

  fetchMock.mockResolvedValueOnce(answer("Hello again"));
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByText("Hello again");
  expect(sentBody(1)).toEqual(sentBody(0));
  expect(screen.queryByRole("alert")).toBeNull();
});

it("offers to answer a question that was left hanging", () => {
  renderChat({ initialMessages: [{ id: crypto.randomUUID(), role: "user", content: "Are you there?" }] });
  expect(screen.getByText("This message has no answer yet.")).toBeTruthy();
});

it("doesn't load images or run HTML from a reply", () => {
  const content = "![chart](https://evil.example/x.png) <img src=x onerror=alert(1)>";
  renderChat({ initialMessages: [{ id: crypto.randomUUID(), role: "assistant", content }] });
  expect(document.querySelector("img")).toBeNull();
});
