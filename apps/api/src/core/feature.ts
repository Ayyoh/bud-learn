import type { Hono } from "hono";
import type { Embedder } from "../ai/embedder.ts";
import type { Models } from "../ai/models.ts";
import type { AuthenticatedEnv } from "../http/router.ts";
import type { ChangeFeed } from "../infra/db/changes.ts";
import type { Database } from "../infra/db/client.ts";
import type { FileStorage } from "../infra/storage/storage.ts";

/** What every feature can build on. */
export interface Platform {
  db: Database;
  changes: ChangeFeed;
  models: Models;
  embedder: Embedder;
  storage: FileStorage;
  tutorDailyLimit: number;
  /** Live updates end after this and the page connects again. Without it they stay open. */
  streamMaxMs?: number;
}

/** Work done outside a request, by the worker. */
export interface Processor {
  name: string;
  /** Does one waiting piece of work. Returns false when there is nothing to do. */
  runNext: () => Promise<boolean>;
}

/** What a feature adds to the server. Everything is optional. */
export interface Feature {
  /** Only for signed-in students: the check is added when these are mounted. */
  routes?: Hono<AuthenticatedEnv>;
  /** Open to anyone. */
  publicRoutes?: Hono<AuthenticatedEnv>;
  /** For features that take in more than an ordinary request holds. */
  bodyLimit?: { bytes: number; message?: string };
  processors?: Processor[];
}
