import { serve } from "@hono/node-server";
import { createLocalEmbedder } from "./ai/embedder.ts";
import { createModels } from "./ai/models.ts";
import { createApp } from "./app.ts";
import { loadEnv } from "./config/env.ts";
import { createDatabase } from "./infra/db/client.ts";
import { createS3Storage } from "./infra/storage/storage.ts";
import { createAuth } from "./modules/auth/auth.ts";

const env = loadEnv();
const database = createDatabase(env.DATABASE_URL);
const auth = createAuth({ db: database.db, secret: env.BETTER_AUTH_SECRET, webOrigin: env.WEB_ORIGIN });
const app = createApp({
  auth,
  db: database.db,
  models: createModels(env),
  embedder: createLocalEmbedder(),
  storage: createS3Storage(env),
  tutorDailyLimit: env.TUTOR_DAILY_LIMIT,
  isDatabaseReachable: database.isReachable,
});

const server = serve({ fetch: app.fetch, port: env.API_PORT }, ({ port }) => {
  console.log(`API listening on http://localhost:${port}`);
});

let stopping = false;
function shutDown() {
  if (stopping) return;
  stopping = true;
  server.close(() => {
    void database.close().finally(() => process.exit(0));
  });
}
process.on("SIGINT", shutDown);
process.on("SIGTERM", shutDown);
