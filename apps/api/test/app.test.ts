import { afterAll, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.ts";
import { loadEnv } from "../src/config/env.ts";
import { createTestApp, origin as webOrigin, secret } from "./harness.ts";
import { testDatabaseUrl } from "./test-env.ts";

const { dependencies, close } = createTestApp();
afterAll(close);

describe("app", () => {
  it("reports a healthy database", async () => {
    const response = await createApp(dependencies).request("/api/health");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok", database: "up" });
  });

  it("reports an unreachable database", async () => {
    const response = await createApp({ ...dependencies, isDatabaseReachable: async () => false }).request("/api/health");
    expect(response.status).toBe(503);
  });

  it("returns JSON for unknown addresses", async () => {
    const response = await createApp(dependencies).request("/api/nope");
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: { code: "not_found" } });
  });

  it("hides internal error details", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const app = createApp({
      ...dependencies,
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
    const app = createApp(dependencies);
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
    expect(() => loadEnv({ BETTER_AUTH_SECRET: "short" })).toThrow(/DATABASE_URL[\s\S]*BETTER_AUTH_SECRET[\s\S]*WEB_ORIGIN[\s\S]*GROQ_API_KEY/);
  });

  it("removes a trailing slash from the web origin", () => {
    const env = loadEnv({ DATABASE_URL: testDatabaseUrl(), BETTER_AUTH_SECRET: secret, WEB_ORIGIN: `${webOrigin}/`, GROQ_API_KEY: "test", S3_ENDPOINT: "http://localhost:8333", S3_ACCESS_KEY: "test", S3_SECRET_KEY: "test" });
    expect(env.WEB_ORIGIN).toBe(webOrigin);
  });
});
