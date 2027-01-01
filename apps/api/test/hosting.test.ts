import { expect, it } from "vitest";
import { loadEnv } from "../src/config/env.ts";
import { createWaitingRunner } from "../src/infra/jobs/run-waiting.ts";

/** Has as much work as `left` says, and counts what was done. */
function work(left: number) {
  const state = { left, done: 0, looked: 0 };
  const processor = {
    name: "test",
    async runNext() {
      state.looked += 1;
      if (state.left === 0) return false;
      state.left -= 1;
      state.done += 1;
      return true;
    },
  };
  return { state, processor };
}

it("does everything that waits after a request, and stays a moment for more", async () => {
  const { state, processor } = work(2);
  const run = createWaitingRunner([processor], { lingerMs: 60, pauseMs: 5 });
  const running = run(true);
  expect(run(true)).toBeNull();
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(state.done).toBe(2);
  // Such as a document that is tried again.
  state.left = 1;
  await running;
  expect(state.done).toBe(3);
  state.left = 1;
  await run(true);
  expect(state.done).toBe(4);
});

it("looks only now and then for requests that change nothing", async () => {
  const { state, processor } = work(0);
  const run = createWaitingRunner([processor], { checkEveryMs: 10_000 });
  await run(false);
  expect(run(false)).toBeNull();
  expect(state.looked).toBe(1);
  await run(true);
  expect(state.looked).toBe(2);
});

it("takes no new work once time is running out, and goes on after an error", async () => {
  const { state, processor } = work(5);
  await createWaitingRunner([processor], { takeForMs: 0 })(true);
  expect(state.done).toBe(0);
  const broken = { name: "broken", runNext: () => Promise.reject(new Error("No database")) };
  await createWaitingRunner([broken, processor], { lingerMs: 0 })(true);
  expect(state.done).toBe(5);
});

it("finds the website's address on Vercel by itself", () => {
  const settings = {
    DATABASE_URL: "postgres://a:b@localhost/c",
    BETTER_AUTH_SECRET: "x".repeat(32),
    GROQ_API_KEY: "test",
    S3_ENDPOINT: "http://localhost:8333",
    S3_ACCESS_KEY: "a",
    S3_SECRET_KEY: "b",
    VERCEL_PROJECT_PRODUCTION_URL: "budlearn.vercel.app",
    VERCEL_BRANCH_URL: "budlearn-git-dev.vercel.app",
  };
  expect(loadEnv({ ...settings, VERCEL_ENV: "production" }).WEB_ORIGIN).toBe("https://budlearn.vercel.app");
  expect(loadEnv({ ...settings, VERCEL_ENV: "preview" }).WEB_ORIGIN).toBe("https://budlearn-git-dev.vercel.app");
  expect(loadEnv({ ...settings, VERCEL_ENV: "production", WEB_ORIGIN: "https://bud.example/" }).WEB_ORIGIN).toBe("https://bud.example");
  expect(() => loadEnv({ ...settings, VERCEL_PROJECT_PRODUCTION_URL: undefined, VERCEL_BRANCH_URL: undefined })).toThrow("WEB_ORIGIN");
});
