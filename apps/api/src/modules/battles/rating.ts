import { type BattleOutcome, MAX_MMR_CHANGE } from "@budlearn/contracts";

/** A player this far ahead is expected to win about ten times as often. */
const SPREAD = 400;
const scores: Record<BattleOutcome, number> = { win: 1, draw: 0.5, loss: 0 };

/**
 * How much MMR the first player gains or loses, as in chess: beating someone stronger brings more than beating someone
 * weaker. A win always brings at least 1, and MMR never goes below zero.
 */
export function mmrChange(mine: number, theirs: number, outcome: BattleOutcome): number {
  const expected = 1 / (1 + 10 ** ((theirs - mine) / SPREAD));
  const change = Math.round(MAX_MMR_CHANGE * (scores[outcome] - expected));
  if (outcome === "win") return Math.max(1, change);
  // Adding zero turns -0 into 0.
  return Math.max(-mine, outcome === "loss" ? Math.min(-1, change) : change) + 0;
}
