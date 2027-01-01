import { createLocalEmbedder } from "./ai/embedder.ts";
import { createModels } from "./ai/models.ts";
import type { Env } from "./config/env.ts";
import type { Platform } from "./core/feature.ts";
import { createChangeFeed } from "./infra/db/changes.ts";
import { createDatabase } from "./infra/db/client.ts";
import { createS3Storage } from "./infra/storage/storage.ts";

interface HostOptions {
  /** Where the embedding model may be saved, on hosts where the project's own folder can't be written to. */
  modelCache?: string;
  /** For hosts that end long requests. */
  streamMaxMs?: number;
}

/** The real services, as both the API and the worker use them. Tests bring their own. */
export function createPlatform(env: Env, { modelCache, streamMaxMs }: HostOptions = {}) {
  const database = createDatabase(env.DATABASE_URL);
  const platform: Platform = {
    db: database.db,
    changes: createChangeFeed(env.DATABASE_URL_UNPOOLED ?? env.DATABASE_URL),
    models: createModels(env),
    embedder: createLocalEmbedder(modelCache),
    storage: createS3Storage(env),
    tutorDailyLimit: env.TUTOR_DAILY_LIMIT,
    ...(streamMaxMs && { streamMaxMs }),
  };
  return { platform, database };
}
