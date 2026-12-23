import { currentUserSchema } from "@budlearn/contracts";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import { createDatabase } from "../src/infra/db/client.ts";
import { account, session, user } from "../src/infra/db/schema.ts";
import { createAuth } from "../src/modules/auth/auth.ts";
import { testDatabaseUrl } from "./test-env.ts";

const origin = "http://localhost:5173";
const database = createDatabase(testDatabaseUrl());
const auth = createAuth({ db: database.db, secret: "test-secret-that-is-long-enough-123", webOrigin: origin });
const app = createApp({ auth, isDatabaseReachable: database.isReachable });

const student = { name: "Ana Reyes", email: "ana@example.com", password: "correct-horse-battery" };

function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  return app.request(`${origin}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin, ...headers },
    body: JSON.stringify(body),
  });
}
const cookieFrom = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
const getMe = (cookie?: string) => app.request(`${origin}/api/me`, { headers: cookie ? { Cookie: cookie } : {} });

beforeEach(async () => {
  await database.db.delete(user);
});
afterAll(() => database.close());

describe("authentication", () => {
  it("rejects a request without a session", async () => {
    const response = await getMe();
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: { code: "unauthorized" } });
  });

  it("rejects a forged session cookie", async () => {
    expect((await getMe("better-auth.session_token=forged.signature")).status).toBe(401);
  });

  it("signs a student up and returns only their public fields", async () => {
    const signUp = await post("/api/auth/sign-up/email", student);
    expect(signUp.status).toBe(200);
    expect(signUp.headers.getSetCookie().join()).toMatch(/HttpOnly/i);

    const me = await getMe(cookieFrom(signUp));
    const body = await me.json();
    expect(currentUserSchema.strict().parse(body)).toMatchObject({ name: student.name, email: student.email });
  });

  it("stores a hash instead of the password", async () => {
    await post("/api/auth/sign-up/email", student);
    const [stored] = await database.db.select().from(account);
    expect(stored?.password).toBeTruthy();
    expect(stored?.password).not.toContain(student.password);
  });

  it("rejects short passwords and duplicate emails", async () => {
    expect((await post("/api/auth/sign-up/email", { ...student, password: "short" })).status).toBe(400);
    expect((await post("/api/auth/sign-up/email", student)).status).toBe(200);
    expect((await post("/api/auth/sign-up/email", student)).status).toBeGreaterThanOrEqual(400);
    expect(await database.db.select().from(user)).toHaveLength(1);
  });

  it("signs in with the right password only", async () => {
    await post("/api/auth/sign-up/email", student);
    const { email, password } = student;
    expect((await post("/api/auth/sign-in/email", { email, password: "wrong-password" })).status).toBe(401);
    const signIn = await post("/api/auth/sign-in/email", { email, password });
    expect(signIn.status).toBe(200);
    expect((await getMe(cookieFrom(signIn))).status).toBe(200);
  });

  it("ends the session on sign-out", async () => {
    const cookie = cookieFrom(await post("/api/auth/sign-up/email", student));
    expect((await post("/api/auth/sign-out", {}, { Cookie: cookie })).status).toBe(200);
    expect(await database.db.select().from(session)).toHaveLength(0);
    expect((await getMe(cookie)).status).toBe(401);
  });

  it("refuses signed-in requests from another website", async () => {
    const cookie = cookieFrom(await post("/api/auth/sign-up/email", student));
    const response = await post("/api/auth/update-user", { name: "Hacked" }, { Cookie: cookie, Origin: "https://evil.example" });
    expect(response.status).toBe(403);
  });
});
