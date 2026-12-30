/** Where the student is, which decides when their day starts. */
export const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Shows a calendar day such as 2026-01-31, which has no time of its own. */
export const formatDay = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, { ...options, timeZone: "UTC" });

/** Says when something happened, such as "Today, 3:15 PM" or "Dec 28, 2026, 3:15 PM". */
export function formatMoment(iso: string, now = new Date()): string {
  const moment = new Date(iso);
  const time = moment.toLocaleTimeString(undefined, { timeStyle: "short" });
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (moment.toDateString() === now.toDateString()) return `Today, ${time}`;
  if (moment.toDateString() === yesterday.toDateString()) return `Yesterday, ${time}`;
  return `${moment.toLocaleDateString(undefined, { dateStyle: "medium" })}, ${time}`;
}

/** The date and time here, such as 2026-01-31T15:30. */
export function localNow(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export const localToday = () => localNow().slice(0, 10);
