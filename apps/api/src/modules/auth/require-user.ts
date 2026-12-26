import { createMiddleware } from "hono/factory";
import { AppError } from "../../core/errors.ts";
import type { AuthenticatedEnv } from "../../http/router.ts";
import type { Auth } from "./auth.ts";

/** Rejects requests without a valid session and exposes the student as `c.get("user")`. */
export function requireUser(auth: Auth) {
  return createMiddleware<AuthenticatedEnv>(async (c, next) => {
    const session = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!session) throw new AppError("unauthorized", "Sign in to continue.");
    c.set("user", session.user);
    await next();
  });
}
