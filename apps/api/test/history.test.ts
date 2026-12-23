import { expect, it } from "vitest";
import { HISTORY_MAX_CHARS, messagesToSummarize, recentHistory } from "../src/modules/tutor/history.ts";

const messages = (...sizes: number[]) =>
  sizes.map((size, index) => ({
    id: String(index),
    role: index % 2 ? ("assistant" as const) : ("user" as const),
    content: "x".repeat(size),
    sources: [],
    position: index + 1,
  }));
const positions = (list: { position: number }[]) => list.map(({ position }) => position);

it("keeps a short history whole", () => {
  const short = messages(100, 200, 300);
  expect(recentHistory(short)).toEqual(short);
  expect(messagesToSummarize(short)).toEqual([]);
});

it("drops the oldest messages first when over budget", () => {
  expect(positions(recentHistory(messages(4000, 4000, 4000, 1000)))).toEqual([3, 4]);
});

it("always sends the newest message, even if it is oversized", () => {
  expect(positions(recentHistory(messages(10, HISTORY_MAX_CHARS + 1)))).toEqual([2]);
});

it("summarizes older messages and keeps the latest exchange", () => {
  expect(positions(messagesToSummarize(messages(4000, 4000, 4000, 1000)))).toEqual([1, 2]);
  expect(positions(messagesToSummarize(messages(3000, 9000, 9000)))).toEqual([1]);
});
