import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { loadEnv } from "./config/env.ts";
import { createAuth } from "./modules/auth/index.ts";
import { createPeopleFeature } from "./modules/people/index.ts";
import { createPlatform } from "./platform.ts";

const env = loadEnv();
const { platform, database } = createPlatform(env);
const auth = createAuth({
  db: platform.db,
  secret: env.BETTER_AUTH_SECRET,
  webOrigin: env.WEB_ORIGIN,
  onSignUp: createPeopleFeature(platform).service.own,
});
const app = createApp({ ...platform, auth, isDatabaseReachable: database.isReachable });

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
  // Open pages keep a connection for as long as this runs, which would keep the server from closing.
  void platform.changes.close();
}
process.on("SIGINT", shutDown);
process.on("SIGTERM", shutDown);
