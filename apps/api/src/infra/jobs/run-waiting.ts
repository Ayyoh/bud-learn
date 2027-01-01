import type { Processor } from "../../core/feature.ts";

interface WaitingOptions {
  /** Requests that change nothing look for work at most this often. */
  checkEveryMs?: number;
  /** After doing something, how long to stay for more, such as a document that is tried again a little later. */
  lingerMs?: number;
  pauseMs?: number;
  /** No new work after this, so what has begun can finish before the host ends it. */
  takeForMs?: number;
}

/**
 * For hosts that only run while there are requests, where the worker can't keep running. Every request calls this, and work
 * that is waiting gets done next to it. Returns a promise to keep the host awake for, or null when there is nothing to start.
 * Work that is cut off anyway is taken again later, because each claim runs out.
 */
export function createWaitingRunner(processors: Processor[], options: WaitingOptions = {}) {
  const { checkEveryMs = 5_000, lingerMs = 20_000, pauseMs = 1_000, takeForMs = 120_000 } = options;
  const states = processors.map((processor) => ({ processor, isRunning: false, asked: false }));
  let checkedAt = -Infinity;

  async function run(state: (typeof states)[number]) {
    state.isRunning = true;
    const startedAt = Date.now();
    let lingerUntil = 0;
    try {
      while (Date.now() - startedAt < takeForMs) {
        state.asked = false;
        if (await state.processor.runNext()) lingerUntil = Date.now() + lingerMs;
        else if (Date.now() < lingerUntil) await new Promise((resolve) => setTimeout(resolve, pauseMs));
        else if (!state.asked) break;
      }
    } catch (error) {
      console.error(`Couldn't check for ${state.processor.name}:`, error instanceof Error ? error.message : error);
    } finally {
      state.isRunning = false;
    }
  }

  return (mayHaveAdded: boolean): Promise<unknown> | null => {
    if (!mayHaveAdded && Date.now() - checkedAt < checkEveryMs) return null;
    checkedAt = Date.now();
    for (const state of states) state.asked = true;
    const idle = states.filter((state) => !state.isRunning);
    return idle.length > 0 ? Promise.all(idle.map(run)) : null;
  };
}
