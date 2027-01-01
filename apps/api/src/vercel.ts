import { attachDatabasePool, waitUntil } from "@vercel/functions";
import { Hono } from "hono";
import { createApp } from "./app.ts";
import { loadEnv } from "./config/env.ts";
import { createFeatures } from "./features.ts";
import { createWaitingRunner } from "./infra/jobs/run-waiting.ts";
import { createAuth } from "./modules/auth/index.ts";
import { createPeopleFeature } from "./modules/people/index.ts";
import { createPlatform } from "./platform.ts";

// The API as Vercel runs it: without `server.ts`, because Vercel hands over the requests, and without `worker.ts`, because
// nothing keeps running there. The worker's work is done after answering a request instead.

/** Vercel ends a request after 300 seconds. Live updates stop before that, and the page connects again. */
const STREAM_MAX_MS = 280_000;

const env = loadEnv();
const { platform, database } = createPlatform(env, { modelCache: "/tmp/models", streamMaxMs: STREAM_MAX_MS });
attachDatabasePool(database.pool);
const auth = createAuth({
  db: platform.db,
  secret: env.BETTER_AUTH_SECRET,
  webOrigin: env.WEB_ORIGIN,
  onSignUp: createPeopleFeature(platform).service.own,
});
const app = createApp({ ...platform, auth, isDatabaseReachable: database.isReachable });
const runWaiting = createWaitingRunner(createFeatures(platform).flatMap((feature) => feature.processors ?? []));

const server = new Hono();
server.all("*", async (c) => {
  const response = await app.fetch(c.req.raw);
  const work = runWaiting(c.req.method !== "GET");
  if (work) waitUntil(work);
  return response;
});
export default server;
