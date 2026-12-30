import { loadEnv } from "./config/env.ts";
import { createFeatures } from "./features.ts";
import { runProcessors } from "./infra/jobs/run-processors.ts";
import { createPlatform } from "./platform.ts";

// Does the features' background work, such as reading documents and writing quizzes. Separate from the API so heavy
// files can't slow it down.

const { platform, database } = createPlatform(loadEnv());
const processors = createFeatures(platform).flatMap((feature) => feature.processors ?? []);

const stopping = new AbortController();
process.on("SIGINT", () => stopping.abort());
process.on("SIGTERM", () => stopping.abort());

console.log("Worker ready.");
await runProcessors(processors, stopping.signal);
await database.close();
