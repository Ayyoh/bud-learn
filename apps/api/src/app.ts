import type { Health } from "@budlearn/contracts";
import { secureHeaders } from "hono/secure-headers";
import type { Platform } from "./core/feature.ts";
import { createFeatures } from "./features.ts";
import { errorResponse, handleError } from "./http/errors.ts";
import { createRouter, mountFeature } from "./http/router.ts";
import { type Auth, createAuthFeature, requireUser } from "./modules/auth/index.ts";

export interface AppDependencies extends Platform {
  auth: Auth;
  isDatabaseReachable: () => Promise<boolean>;
}

export function createApp({ auth, isDatabaseReachable, ...platform }: AppDependencies) {
  const app = createRouter();
  app.use(secureHeaders());

  app.get("/api/health", async (c) => {
    const reachable = await isDatabaseReachable();
    const health: Health = { status: reachable ? "ok" : "degraded", database: reachable ? "up" : "down" };
    return c.json(health, reachable ? 200 : 503);
  });
  const signedIn = requireUser(auth);
  for (const feature of [createAuthFeature(auth), ...createFeatures(platform)]) mountFeature(app, feature, signedIn);

  app.notFound((c) => errorResponse(c, 404, "not_found", "That address doesn't exist."));
  app.onError(handleError);
  return app;
}
