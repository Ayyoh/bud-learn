import { createLocalEmbedder } from "./ai/embedder.ts";
import { createModels } from "./ai/models.ts";
import { loadEnv } from "./config/env.ts";
import { createDatabase } from "./infra/db/client.ts";
import { createS3Storage } from "./infra/storage/storage.ts";
import { createImageReader } from "./modules/documents/image.ts";
import { createDocumentProcessor } from "./modules/documents/processor.ts";
import { createDocumentRepository } from "./modules/documents/repository.ts";
import { createDeckWriter } from "./modules/flashcards/writer.ts";
import { createProfileRepository } from "./modules/profile/repository.ts";
import { createQuizWriter } from "./modules/quizzes/writer.ts";
import { createMaterialReader } from "./modules/study/material.ts";
import { createStudyProcessor } from "./modules/study/processor.ts";
import { createStudyRepository } from "./modules/study/repository.ts";
import { createSubjectRepository } from "./modules/subjects/repository.ts";

// Reads uploaded documents and writes study guides, quizzes and flashcards. Separate from the API so heavy files can't slow it down.

const IDLE_MS = 1000;
const AFTER_ERROR_MS = 10_000;

const env = loadEnv();
const models = createModels(env);
const database = createDatabase(env.DATABASE_URL);
const embedder = createLocalEmbedder();
const documents = createDocumentRepository(database.db);
const subjects = createSubjectRepository(database.db);
const documentProcessor = createDocumentProcessor({
  documents,
  storage: createS3Storage(env),
  embedder,
  summaryModel: models.summary,
  readImage: createImageReader(models.vision),
});
const studyProcessor = createStudyProcessor({
  sets: createStudyRepository(database.db),
  subjects,
  readMaterial: createMaterialReader({ documents, subjects, profiles: createProfileRepository(database.db), embedder }),
  writers: { quiz: createQuizWriter(models.author), deck: createDeckWriter(models.author) },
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

async function keepRunning(name: string, processor: { runNext: () => Promise<boolean> }) {
  while (!stopping.signal.aborted) {
    try {
      if (!(await processor.runNext())) await pause(IDLE_MS);
    } catch (error) {
      console.error(`Worker couldn't check for ${name}:`, error instanceof Error ? error.message : error);
      await pause(AFTER_ERROR_MS);
    }
  }
}

console.log("Worker ready.");
// Side by side, so a quiz doesn't wait behind a long document.
await Promise.all([keepRunning("documents", documentProcessor), keepRunning("quizzes and flashcards", studyProcessor)]);
await database.close();
