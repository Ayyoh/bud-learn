import { afterAll, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.ts";
import { loadEnv } from "../src/config/env.ts";
import { createDatabase } from "../src/infra/db/client.ts";
import { createAuth } from "../src/modules/auth/auth.ts";
import { testDatabaseUrl } from "./test-env.ts";

const secret = "test-secret-that-is-long-enough-123";
const webOrigin = "http://localhost:5173";
const database = createDatabase(testDatabaseUrl());
const auth = createAuth({ db: database.db, secret, webOrigin });
afterAll(() => database.close());

describe("app", () => {
  it("reports a healthy database", async () => {
    const response = await createApp({ auth, isDatabaseReachable: database.isReachable }).request("/api/health");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok", database: "up" });
  });

  it("reports an unreachable database", async () => {
    const response = await createApp({ auth, isDatabaseReachable: async () => false }).request("/api/health");
    expect(response.status).toBe(503);
  });

  it("returns JSON for unknown addresses", async () => {
    const response = await createApp({ auth, isDatabaseReachable: database.isReachable }).request("/api/nope");
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: { code: "not_found" } });
  });

  it("hides internal error details", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const app = createApp({
      auth,
      isDatabaseReachable: async () => {
        throw new Error("password=hunter2");
      },
    });
    const response = await app.request("/api/health");
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("hunter2");
    log.mockRestore();
  });

  it("rejects oversized requests", async () => {
    const app = createApp({ auth, isDatabaseReachable: database.isReachable });
    const response = await app.request("/api/auth/sign-in/email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "x".repeat(1024 * 1024 + 1),
    });
    expect(response.status).toBe(413);
  });
});

describe("loadEnv", () => {
  it("names every invalid setting", () => {
    expect(() => loadEnv({ BETTER_AUTH_SECRET: "short" })).toThrow(/DATABASE_URL[\s\S]*BETTER_AUTH_SECRET[\s\S]*WEB_ORIGIN/);
  });

  it("removes a trailing slash from the web origin", () => {
    const env = loadEnv({ DATABASE_URL: testDatabaseUrl(), BETTER_AUTH_SECRET: secret, WEB_ORIGIN: `${webOrigin}/` });
    expect(env.WEB_ORIGIN).toBe(webOrigin);
  });
});
