import { Hono, type MiddlewareHandler } from "hono";
import type { AuthenticatedEnv } from "../auth/require-user.ts";
import type { StatisticsRepository } from "./repository.ts";

export function createStatisticsRoutes(statistics: StatisticsRepository, signedIn: MiddlewareHandler<AuthenticatedEnv>) {
  return new Hono<AuthenticatedEnv>().get("/statistics", signedIn, async (c) =>
    c.json(await statistics.find(c.get("user").id)),
  );
}
