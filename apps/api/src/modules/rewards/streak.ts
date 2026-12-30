import { addDays } from "@budlearn/contracts";

/** Works out streaks from the days the goal was reached, oldest first. Today only counts once it is reached, and doesn't break anything before that. */
export function streakOf(goalDays: string[], today: string): { current: number; best: number } {
  let best = 0;
  let run = 0;
  let previous: string | null = null;
  for (const day of goalDays) {
    run = previous !== null && addDays(previous, 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }
  const reached = new Set(goalDays);
  let current = 0;
  for (let day = reached.has(today) ? today : addDays(today, -1); reached.has(day); day = addDays(day, -1)) current += 1;
  return { current, best };
}
