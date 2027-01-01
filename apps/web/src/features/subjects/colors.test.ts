import { expect, it } from "vitest";
import { subjectColors } from "./colors";

const subjects = Array.from({ length: 10 }, (_, index) => ({
  id: `${(index * 7) % 10}-subject`,
  createdAt: `2026-01-${10 + index}T00:00:00.000Z`,
}));

it("gives subjects different colors while any are left, whatever order they're listed in", () => {
  expect(new Set(subjectColors(subjects.slice(0, 8)).values()).size).toBe(8);
  expect(subjectColors([...subjects].reverse())).toEqual(subjectColors(subjects));
});

it("never changes a subject's color when another is added", () => {
  const all = subjectColors(subjects);
  for (let count = 1; count < subjects.length; count++) {
    for (const [id, color] of subjectColors(subjects.slice(0, count))) expect(all.get(id)).toBe(color);
  }
});
