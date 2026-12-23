import { createMiddleware } from "hono/factory";
import { errorResponse } from "../../http/errors.ts";
import type { Auth, AuthUser } from "./auth.ts";

export type AuthenticatedEnv = { Variables: { user: AuthUser } };

/** Rejects requests without a valid session and exposes the student as `c.get("user")`. */
export function requireUser(auth: Auth) {
  return createMiddleware<AuthenticatedEnv>(async (c, next) => {
    const session = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!session) return errorResponse(c, 401, "unauthorized", "Sign in to continue.");
    c.set("user", session.user);
    await next();
  });
}
