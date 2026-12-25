import { addDays, daysBetween, type Schedule, weekdayOf } from "@budlearn/contracts";

export type Month = string;

export const monthOf = (day: string): Month => day.slice(0, 7);

export function addMonths(month: Month, count: number): Month {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + count);
  return date.toISOString().slice(0, 7);
}

/** The weeks a month touches, each from Monday to Sunday. */
export function weeksOf(month: Month): string[][] {
  const first = `${month}-01`;
  const last = addDays(`${addMonths(month, 1)}-01`, -1);
  const start = addDays(first, -((weekdayOf(first) + 6) % 7));
  const days = daysBetween(start, addDays(last, (7 - weekdayOf(last)) % 7));
  return Array.from({ length: days.length / 7 }, (_, week) => days.slice(week * 7, week * 7 + 7));
}

export interface Bar {
  schedule: Schedule;
  /** Row under the dates, from 0. */
  lane: number;
  /** Columns of the week, from 0, both included. */
  from: number;
  to: number;
}

/** Places a week's schedules in as few rows as possible, without overlap. */
export function barsFor(week: string[], schedules: Schedule[]): Bar[] {
  const [monday = "", sunday = ""] = [week[0], week.at(-1)];
  const laneEnds: number[] = [];
  return schedules
    .filter(({ startDate, endDate }) => startDate <= sunday && endDate >= monday)
    .map((schedule) => {
      const from = Math.max(0, week.indexOf(schedule.startDate));
      const end = week.indexOf(schedule.endDate);
      const to = end === -1 ? 6 : end;
      const free = laneEnds.findIndex((laneEnd) => laneEnd < from);
      const lane = free === -1 ? laneEnds.length : free;
      laneEnds[lane] = to;
      return { schedule, lane, from, to };
    });
}
