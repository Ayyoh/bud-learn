import { addDays, daysBetween } from "@budlearn/contracts";

/** The longest streak in the days the goal was reached. A frozen day joins the days around it without counting itself. */
export function bestStreakOf(goalDays: string[], frozenDays: string[]): number {
  const reached = new Set(goalDays);
  const linked = new Set([...goalDays, ...frozenDays]);
  let best = 0;
  let run = 0;
  let previous: string | null = null;
  for (const day of [...linked].sort()) {
    if (previous === null || addDays(previous, 1) !== day) run = 0;
    if (reached.has(day)) run += 1;
    best = Math.max(best, run);
    previous = day;
  }
  return best;
}

/** Today only counts once the goal is reached, and doesn't break anything before that. */
export function streakOf(goalDays: string[], frozenDays: string[], today: string): { current: number; best: number } {
  const reached = new Set(goalDays);
  const linked = new Set([...goalDays, ...frozenDays]);
  let current = 0;
  for (let day = linked.has(today) ? today : addDays(today, -1); linked.has(day); day = addDays(day, -1)) {
    if (reached.has(day)) current += 1;
  }
  return { current, best: bestStreakOf(goalDays, frozenDays) };
}

export interface Freeze {
  id: string;
  boughtOn: string;
  usedOn: string | null;
}

/**
 * Which freezes to use for the days missed since the last one that counted. All of those days or none: covering only some
 * would waste freezes on a streak that is lost anyway. Expects the freezes in the order they were bought.
 */
export function coverMissedDays(goalDays: string[], freezes: Freeze[], today: string): { id: string; usedOn: string }[] {
  const last = [...goalDays, ...freezes.flatMap(({ usedOn }) => usedOn ?? [])].sort().at(-1);
  if (!last) return [];
  const missed = daysBetween(addDays(last, 1), addDays(today, -1));
  const unused = freezes.filter(({ usedOn }) => usedOn === null);
  const used = missed.flatMap((day, index) => {
    const freeze = unused[index];
    return freeze && freeze.boughtOn <= day ? [{ id: freeze.id, usedOn: day }] : [];
  });
  return used.length === missed.length ? used : [];
}
