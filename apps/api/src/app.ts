import type { Health } from "@budlearn/contracts";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import { secureHeaders } from "hono/secure-headers";
import { errorResponse } from "./http/errors.ts";
import type { Models } from "./ai/models.ts";
import type { Database } from "./infra/db/client.ts";
import type { Auth } from "./modules/auth/auth.ts";
import { requireUser } from "./modules/auth/require-user.ts";
import { createAuthRoutes } from "./modules/auth/routes.ts";
import { createDrawingRepository } from "./modules/drawings/repository.ts";
import { createDrawingRoutes } from "./modules/drawings/routes.ts";
import { createProfileRepository } from "./modules/profile/repository.ts";
import { createProfileRoutes } from "./modules/profile/routes.ts";
import { createSubjectRepository } from "./modules/subjects/repository.ts";
import { createSubjectRoutes } from "./modules/subjects/routes.ts";
import { createTutorRepository } from "./modules/tutor/repository.ts";
import { createTutorRoutes } from "./modules/tutor/routes.ts";
import { createTutorService } from "./modules/tutor/service.ts";

const MAX_BODY_BYTES = 1024 * 1024;
const MAX_DRAWING_BYTES = 5 * 1024 * 1024;

export interface AppDependencies {
  auth: Auth;
  db: Database;
  models: Models;
  tutorDailyLimit: number;
  isDatabaseReachable: () => Promise<boolean>;
}

export function createApp({ auth, db, models, tutorDailyLimit, isDatabaseReachable }: AppDependencies) {
  const app = new Hono();
  const signedIn = requireUser(auth);
  const subjects = createSubjectRepository(db);
  const profiles = createProfileRepository(db);
  const conversations = createTutorRepository(db);
  const tutor = createTutorService({ conversations, subjects, profiles, models, dailyLimit: tutorDailyLimit });

  app.use(secureHeaders());
  const limitBody = (maxSize: number) =>
    bodyLimit({ maxSize, onError: (c) => errorResponse(c, 413, "payload_too_large", "That request is too large.") });
  const [ordinaryLimit, drawingLimit] = [limitBody(MAX_BODY_BYTES), limitBody(MAX_DRAWING_BYTES)];
  app.use("/api/*", (c, next) => (c.req.path.startsWith("/api/drawings/") ? drawingLimit : ordinaryLimit)(c, next));

  app.get("/api/health", async (c) => {
    const reachable = await isDatabaseReachable();
    const health: Health = { status: reachable ? "ok" : "degraded", database: reachable ? "up" : "down" };
    return c.json(health, reachable ? 200 : 503);
  });
  app.route("/api", createAuthRoutes(auth));
  app.route("/api", createProfileRoutes(profiles, signedIn));
  app.route("/api", createSubjectRoutes(subjects, signedIn));
  app.route("/api", createDrawingRoutes(createDrawingRepository(db), signedIn));
  app.route("/api", createTutorRoutes(tutor, conversations, signedIn));

  app.notFound((c) => errorResponse(c, 404, "not_found", "That address doesn't exist."));
  app.onError((error, c) => {
    if (error instanceof HTTPException && error.status < 500) {
      const code = error.status === 404 ? "not_found" : "bad_request";
      return errorResponse(c, error.status, code, error.message || "The request isn't valid.");
    }
    console.error(`${c.req.method} ${c.req.path} failed:`, error);
    return errorResponse(c, 500, "internal_error", "Something went wrong on our side. Try again.");
  });

  return app;
}
