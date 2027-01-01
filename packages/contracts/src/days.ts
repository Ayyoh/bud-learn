// Calendar days such as "2026-01-31". They have no time or time zone, so they are always worked out in UTC.

const startOf = (day: string) => new Date(`${day}T00:00:00Z`);

export function addDays(day: string, count: number): string {
  const date = startOf(day);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

/** 0 is Sunday. */
export const weekdayOf = (day: string) => startOf(day).getUTCDay();

/** The Monday of the week a day is in. */
export const mondayOf = (day: string) => addDays(day, -((weekdayOf(day) + 6) % 7));

/** Every day from start to end, both included. Empty when the end comes first. */
export function daysBetween(start: string, end: string): string[] {
  const count = Math.round((startOf(end).getTime() - startOf(start).getTime()) / 86_400_000) + 1;
  return Array.from({ length: Math.max(0, count) }, (_, index) => addDays(start, index));
}
