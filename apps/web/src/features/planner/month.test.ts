import type { Schedule } from "@budlearn/contracts";
import { expect, it } from "vitest";
import { addMonths, barsFor, weeksOf } from "./month";

it("fills each month with whole weeks from Monday", () => {
  const december = weeksOf("2026-12");
  expect(december).toHaveLength(5);
  expect([december[0]?.[0], december[4]?.[6]]).toEqual(["2026-11-30", "2027-01-03"]);
  // February 2027 starts on a Monday and ends on a Sunday.
  expect(weeksOf("2027-02").flat()).toHaveLength(28);
  expect(addMonths("2026-12", 1)).toBe("2027-01");
});

it("stacks schedules that share days and reuses free rows", () => {
  const schedule = (id: string, startDate: string, endDate: string) => ({ id, startDate, endDate }) as Schedule;
  const week = weeksOf("2026-12")[3] ?? [];
  const bars = barsFor(week, [
    schedule("before", "2026-12-15", "2026-12-22"),
    schedule("overlaps", "2026-12-22", "2026-12-24"),
    schedule("fits", "2026-12-23", "2027-01-05"),
    schedule("elsewhere", "2026-12-28", "2026-12-29"),
  ]);
  expect(bars.map(({ schedule, lane, from, to }) => [schedule.id, lane, from, to])).toEqual([
    ["before", 0, 0, 1],
    ["overlaps", 1, 1, 3],
    ["fits", 0, 2, 6],
  ]);
});
