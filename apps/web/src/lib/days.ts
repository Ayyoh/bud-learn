/** Where the student is, which decides when their day starts. */
export const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Shows a calendar day such as 2026-01-31, which has no time of its own. */
export const formatDay = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, { ...options, timeZone: "UTC" });

export const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
