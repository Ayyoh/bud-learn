import type { Gains } from "./gains";

type Listener = (gains: Gains) => void;
const listeners = new Set<Listener>();

/** Shows what was earned, on whichever page is open. */
export const celebrate = (gains: Gains) => listeners.forEach((listener) => listener(gains));

export function onCelebrate(listener: Listener): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
