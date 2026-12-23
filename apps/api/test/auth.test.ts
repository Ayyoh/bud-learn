import { currentUserSchema } from "@budlearn/contracts";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { account, session, user } from "../src/infra/db/schema.ts";
import { cookieFrom, createTestApp, origin } from "./harness.ts";

const { app, db, close, send, removeUsers } = createTestApp();

const student = { name: "Ana Reyes", email: "auth-suite@example.com", password: "correct-horse-battery" };

const post = (path: string, body: unknown, headers?: Record<string, string>) => send("POST", path, body, headers);
const getMe = (cookie?: string) => app.request(`${origin}/api/me`, { headers: cookie ? { Cookie: cookie } : {} });

beforeEach(async () => {
  await removeUsers(student.email);
});
afterAll(close);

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
    const [stored] = await db
      .select({ password: account.password })
      .from(account)
      .innerJoin(user, eq(user.id, account.userId))
      .where(eq(user.email, student.email));
    expect(stored?.password).toBeTruthy();
    expect(stored?.password).not.toContain(student.password);
  });

  it("rejects short passwords and duplicate emails", async () => {
    expect((await post("/api/auth/sign-up/email", { ...student, password: "short" })).status).toBe(400);
    expect((await post("/api/auth/sign-up/email", student)).status).toBe(200);
    expect((await post("/api/auth/sign-up/email", student)).status).toBeGreaterThanOrEqual(400);
    expect(await db.select().from(user).where(eq(user.email, student.email))).toHaveLength(1);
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
    const sessions = await db
      .select({ id: session.id })
      .from(session)
      .innerJoin(user, eq(user.id, session.userId))
      .where(eq(user.email, student.email));
    expect(sessions).toHaveLength(0);
    expect((await getMe(cookie)).status).toBe(401);
  });

  it("keeps several accounts signed in, switches between them and signs out of one", async () => {
    const other = { ...student, name: "Ben", email: "auth-suite-2@example.com" };
    await removeUsers(other.email);
    /** Cookies as a browser would keep them. */
    const jar = new Map<string, string>();
    const browse = async (method: string, path: string, body?: unknown) => {
      const response = await send(method, path, body, { Cookie: [...jar].map(([name, value]) => `${name}=${value}`).join("; ") });
      for (const cookie of response.headers.getSetCookie()) {
        const [, name = "", value = ""] = /^([^=]+)=([^;]*)/.exec(cookie) ?? [];
        if (value && !/max-age=0/i.test(cookie)) jar.set(name, value);
        else jar.delete(name);
      }
      return response;
    };
    const whoAmI = async () => ((await (await browse("GET", "/api/me")).json()) as { name?: string }).name;
    const accounts = async () =>
      (await (await browse("GET", "/api/auth/multi-session/list-device-sessions")).json()) as {
        session: { token: string };
        user: { name: string };
      }[];

    await browse("POST", "/api/auth/sign-up/email", student);
    // As if this session began before accounts could be switched.
    for (const name of jar.keys()) if (name.includes("_multi-")) jar.delete(name);
    await accounts();
    await browse("POST", "/api/auth/sign-up/email", other);
    expect(await whoAmI()).toBe("Ben");
    const both = await accounts();
    expect(both.map(({ user }) => user.name).sort()).toEqual(["Ana Reyes", "Ben"]);

    const ana = both.find(({ user }) => user.name === "Ana Reyes")?.session.token;
    expect((await browse("POST", "/api/auth/multi-session/set-active", { sessionToken: ana })).status).toBe(200);
    expect(await whoAmI()).toBe("Ana Reyes");
    // Knowing a token isn't enough: the browser must hold that account's signed cookie.
    expect((await post("/api/auth/multi-session/set-active", { sessionToken: ana })).status).toBe(401);

    expect((await browse("POST", "/api/auth/multi-session/revoke", { sessionToken: ana })).status).toBe(200);
    expect(await whoAmI()).toBe("Ben");
    expect(await accounts()).toHaveLength(1);
    await browse("POST", "/api/auth/sign-out", {});
    expect((await browse("GET", "/api/me")).status).toBe(401);
    await removeUsers(other.email);
  });

  it("refuses signed-in requests from another website", async () => {
    const cookie = cookieFrom(await post("/api/auth/sign-up/email", student));
    const response = await post("/api/auth/update-user", { name: "Hacked" }, { Cookie: cookie, Origin: "https://evil.example" });
    expect(response.status).toBe(403);
  });
});
