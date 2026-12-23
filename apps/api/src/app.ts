import type { Health } from "@budlearn/contracts";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import { secureHeaders } from "hono/secure-headers";
import { errorResponse } from "./http/errors.ts";
import type { Auth } from "./modules/auth/auth.ts";
import { createAuthRoutes } from "./modules/auth/routes.ts";

const MAX_BODY_BYTES = 1024 * 1024;

export interface AppDependencies {
  auth: Auth;
  isDatabaseReachable: () => Promise<boolean>;
}

export function createApp({ auth, isDatabaseReachable }: AppDependencies) {
  const app = new Hono();

  app.use(secureHeaders());
  app.use(
    "/api/*",
    bodyLimit({
      maxSize: MAX_BODY_BYTES,
      onError: (c) => errorResponse(c, 413, "payload_too_large", "That request is too large."),
    }),
  );

  app.get("/api/health", async (c) => {
    const reachable = await isDatabaseReachable();
    const health: Health = { status: reachable ? "ok" : "degraded", database: reachable ? "up" : "down" };
    return c.json(health, reachable ? 200 : 503);
  });
  app.route("/api", createAuthRoutes(auth));

  app.notFound((c) => errorResponse(c, 404, "not_found", "That address doesn't exist."));
  app.onError((error, c) => {
    if (error instanceof HTTPException && error.status < 500) {
      return errorResponse(c, error.status, "bad_request", error.message || "The request isn't valid.");
    }
    console.error(`${c.req.method} ${c.req.path} failed:`, error);
    return errorResponse(c, 500, "internal_error", "Something went wrong on our side. Try again.");
  });

  return app;
}
