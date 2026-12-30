import { afterAll, expect, it } from "vitest";
import { createTestApp } from "./harness.ts";

const { app, close } = createTestApp();
afterAll(close);

const PUBLIC = ["/api/health", "/api/auth/*"];

it("turns away anyone who isn't signed in, on every address that isn't public", async () => {
  const addresses = new Set(
    app.routes.filter(({ path }) => path.startsWith("/api/") && !PUBLIC.includes(path)).map(({ method, path }) => `${method} ${path}`),
  );
  expect(addresses.size).toBeGreaterThan(50);
  for (const address of addresses) {
    const [method = "", path = ""] = address.split(" ");
    const response = await app.request(path.replace(/:\w+/g, crypto.randomUUID()), { method });
    expect(`${address} ${response.status}`).toBe(`${address} 401`);
  }
});

it("gives every address to one feature only", () => {
  const seen = new Map<string, number>();
  // Each is registered three times: for its size limit, the sign-in check and its handler.
  for (const { method, path } of app.routes) seen.set(`${method} ${path}`, (seen.get(`${method} ${path}`) ?? 0) + 1);
  expect([...seen].filter(([, times]) => times > 3)).toEqual([]);
});
