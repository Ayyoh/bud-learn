import type { Processor } from "../../core/feature.ts";

const IDLE_MS = 1000;
const AFTER_ERROR_MS = 10_000;

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal.aborted) return resolve();
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    signal.addEventListener("abort", finish);
  });

async function keepRunning({ name, runNext }: Processor, signal: AbortSignal) {
  while (!signal.aborted) {
    try {
      if (!(await runNext())) await pause(IDLE_MS, signal);
    } catch (error) {
      console.error(`Worker couldn't check for ${name}:`, error instanceof Error ? error.message : error);
      await pause(AFTER_ERROR_MS, signal);
    }
  }
}

/** Runs until the signal stops it. Side by side, so a quiz doesn't wait behind a long document. */
export async function runProcessors(processors: Processor[], signal: AbortSignal): Promise<void> {
  await Promise.all(processors.map((processor) => keepRunning(processor, signal)));
}
