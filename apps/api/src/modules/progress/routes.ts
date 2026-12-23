import { timeZoneSchema } from "@budlearn/contracts";
import { type Context, Hono, type MiddlewareHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import type { AuthenticatedEnv } from "../auth/require-user.ts";
import type { ProgressService } from "./service.ts";

export function parseTimeZone(c: Context): string {
  const result = timeZoneSchema.safeParse(c.req.query("timeZone"));
  if (!result.success) throw new HTTPException(400, { message: "Unknown time zone." });
  return result.data;
}

export function createProgressRoutes(progress: ProgressService, signedIn: MiddlewareHandler<AuthenticatedEnv>) {
  return new Hono<AuthenticatedEnv>().get("/progress", signedIn, async (c) =>
    c.json(await progress.find(c.get("user").id, parseTimeZone(c))),
  );
}
