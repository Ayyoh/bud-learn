import { describe, expect, it } from "vitest";
import { ApiError, createApiClient } from "./index.ts";

const clientReturning = (status: number, body: string) =>
  createApiClient({ baseUrl: "http://api.test", fetch: async () => new Response(body, { status }) });

describe("getCurrentUser", () => {
  it("returns the validated user", async () => {
    const user = { id: "1", name: "Ana", email: "ana@example.com", createdAt: "2026-01-01T00:00:00.000Z" };
    await expect(clientReturning(200, JSON.stringify(user)).getCurrentUser()).resolves.toEqual(user);
  });

  it("returns null when signed out", async () => {
    const body = JSON.stringify({ error: { code: "unauthorized", message: "Sign in to continue." } });
    await expect(clientReturning(401, body).getCurrentUser()).resolves.toBeNull();
  });

  it("throws instead of treating a server failure as signed out", async () => {
    await expect(clientReturning(502, "<html>Bad gateway</html>").getCurrentUser()).rejects.toBeInstanceOf(ApiError);
  });

  it("rejects a response that does not match the contract", async () => {
    await expect(clientReturning(200, "{}").getCurrentUser()).rejects.toThrow();
  });
});
