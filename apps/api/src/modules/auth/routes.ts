import type { CurrentUser } from "@budlearn/contracts";
import { Hono } from "hono";
import type { Auth } from "./auth.ts";
import { requireUser, type AuthenticatedEnv } from "./require-user.ts";

export function createAuthRoutes(auth: Auth) {
  return new Hono<AuthenticatedEnv>()
    .on(["GET", "POST"], "/auth/*", (c) => auth.handler(c.req.raw))
    .get("/me", requireUser(auth), (c) => {
      const { id, name, email, createdAt } = c.get("user");
      return c.json({ id, name, email, createdAt: createdAt.toISOString() } satisfies CurrentUser);
    });
}
