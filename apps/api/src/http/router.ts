import { Hono, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { Feature } from "../core/feature.ts";
import { errorResponse } from "./errors.ts";

const MAX_BODY_BYTES = 1024 * 1024;

export interface Student {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
}
export type AuthenticatedEnv = { Variables: { user: Student } };

/** Starts a feature's routes. In them, `c.get("user")` is the signed-in student. */
export const createRouter = () => new Hono<AuthenticatedEnv>();

/** Adds a feature's routes under /api, with its size limit, and with the sign-in check on all but its public ones. */
export function mountFeature(app: Hono<AuthenticatedEnv>, feature: Feature, signedIn: MiddlewareHandler<AuthenticatedEnv>) {
  const { bytes = MAX_BODY_BYTES, message = "That request is too large." } = feature.bodyLimit ?? {};
  const limitBody = bodyLimit({
    maxSize: bytes,
    onError: (c) => errorResponse(c, 413, "payload_too_large", message),
  });
  // One by one rather than for all of /api, so an address that doesn't exist is still "not found" to everyone.
  for (const { method, path, handler } of feature.publicRoutes?.routes ?? []) {
    app.on(method, `/api${path}`, limitBody, handler);
  }
  for (const { method, path, handler } of feature.routes?.routes ?? []) {
    app.on(method, `/api${path}`, limitBody, signedIn, handler);
  }
}
