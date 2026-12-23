import { createLocalEmbedder } from "./ai/embedder.ts";
import { createModels } from "./ai/models.ts";
import { loadEnv } from "./config/env.ts";
import { createDatabase } from "./infra/db/client.ts";
import { createS3Storage } from "./infra/storage/storage.ts";
import { createImageReader } from "./modules/documents/image.ts";
import { createDocumentProcessor } from "./modules/documents/processor.ts";
import { createDocumentRepository } from "./modules/documents/repository.ts";

// Reads uploaded documents and writes study guides. Separate from the API so heavy files can't slow it down.

const IDLE_MS = 1000;
const AFTER_ERROR_MS = 10_000;

const env = loadEnv();
const models = createModels(env);
const database = createDatabase(env.DATABASE_URL);
const processor = createDocumentProcessor({
  documents: createDocumentRepository(database.db),
  storage: createS3Storage(env),
  embedder: createLocalEmbedder(),
  summaryModel: models.summary,
  readImage: createImageReader(models.vision),
});

const stopping = new AbortController();
process.on("SIGINT", () => stopping.abort());
process.on("SIGTERM", () => stopping.abort());

const pause = (ms: number) =>
  new Promise<void>((resolve) => {
    if (stopping.signal.aborted) return resolve();
    const finish = () => {
      clearTimeout(timer);
      stopping.signal.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    stopping.signal.addEventListener("abort", finish);
  });

console.log("Worker ready for documents.");
while (!stopping.signal.aborted) {
  try {
    if (!(await processor.runNext())) await pause(IDLE_MS);
  } catch (error) {
    console.error("Worker couldn't check for documents:", error instanceof Error ? error.message : error);
    await pause(AFTER_ERROR_MS);
  }
}
await database.close();
