import type { Suggestion } from "@budlearn/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { LiveUpdates } from "./live-updates";

class FakeSource extends EventTarget {
  static CLOSED = 2;
  static all: FakeSource[] = [];
  readyState = 1;
  constructor() {
    super();
    FakeSource.all.push(this);
  }
  close() {
    this.readyState = 2;
  }
  say = (type: string, data = "") => this.dispatchEvent(new MessageEvent(type, { data }));
}
const suggestionsKey = ["people", "suggestions"];
const latest = () => FakeSource.all.at(-1) as FakeSource;
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
let visibility: DocumentVisibilityState;
async function look(state: DocumentVisibilityState) {
  visibility = state;
  document.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeSource.all = [];
  vi.stubGlobal("EventSource", FakeSource);
  visibility = "visible";
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function open() {
  const queryClient = new QueryClient();
  const refresh = vi.spyOn(queryClient, "invalidateQueries");
  render(
    <QueryClientProvider client={queryClient}>
      <LiveUpdates />
    </QueryClientProvider>,
  );
  const refreshed = () => {
    const keys = refresh.mock.calls.map(([filter]) => String(filter?.queryKey?.[0]));
    refresh.mockClear();
    return keys;
  };
  return { queryClient, refreshed };
}

it("loads what changed again, once for changes that come together", async () => {
  const { refreshed } = open();
  latest().say("ready");
  await wait(1000);
  expect(refreshed()).toEqual([]);
  latest().say("message", "planner");
  latest().say("message", "planner");
  latest().say("message", "something-new");
  await wait(300);
  expect(refreshed()).toEqual(["calendar", "reminders"]);
});

it("waits while the student is changing something", async () => {
  const { queryClient, refreshed } = open();
  let finish = () => {};
  const saving = queryClient
    .getMutationCache()
    .build(queryClient, { mutationFn: () => new Promise<void>((resolve) => (finish = resolve)) })
    .execute(undefined);
  latest().say("message", "drawings");
  await wait(1000);
  expect(refreshed()).toEqual([]);
  finish();
  await saving;
  await wait(300);
  expect(refreshed()).toEqual(["drawings"]);
});

it("lets go while hidden, and catches up on everything after being away", async () => {
  const { refreshed } = open();
  latest().say("ready");
  await look("hidden");
  expect(latest().readyState).toBe(2);
  await look("visible");
  expect(FakeSource.all).toHaveLength(2);
  latest().say("ready");
  await wait(300);
  expect(refreshed()).toEqual(expect.arrayContaining(["friends", "quizzes", "documents", "calendar"]));

  // The server refused, as while it restarts.
  latest().readyState = 2;
  latest().say("error");
  await wait(6000);
  expect(FakeSource.all).toHaveLength(3);
});

it("brings the suggestions up to date without changing the others", async () => {
  const person = (username: string) => ({ username }) as Suggestion;
  const { queryClient } = open();
  const suggest = vi.spyOn(api, "suggestFriends").mockResolvedValue([person("ben"), person("cy")]);
  latest().say("message", "friends");
  await wait(300);
  // They were never opened, so there is nothing to renew.
  expect(suggest).not.toHaveBeenCalled();
  queryClient.setQueryData(suggestionsKey, [person("ben"), person("dan")]);
  latest().say("message", "friends");
  await wait(300);
  expect(suggest).toHaveBeenCalledWith(["ben", "dan"]);
  expect(queryClient.getQueryData<Suggestion[]>(suggestionsKey)?.map(({ username }) => username)).toEqual(["ben", "cy"]);
});

it("connects again when the server goes silent without the connection closing", async () => {
  const { refreshed } = open();
  latest().say("ready");
  for (let beat = 0; beat < 6; beat++) {
    await wait(15_000);
    latest().say("beat");
  }
  expect(FakeSource.all).toHaveLength(1);
  await wait(40_000);
  expect(FakeSource.all).toHaveLength(2);
  expect(FakeSource.all[0]?.readyState).toBe(2);
  latest().say("ready");
  await wait(300);
  expect(refreshed()).toContain("messages");
});
