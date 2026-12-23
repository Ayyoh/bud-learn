import { expect, it } from "vitest";
import { defaultRect, fitRect, moveRect, resizeRect } from "./window-rect";

const screen = { width: 1000, height: 800 };
const rect = { x: 100, y: 100, width: 400, height: 300 };

it("resizes from any side while the opposite side stays put", () => {
  expect(resizeRect(rect, "se", 50, 60, screen)).toEqual({ x: 100, y: 100, width: 450, height: 360 });
  expect(resizeRect(rect, "nw", -50, -60, screen)).toEqual({ x: 50, y: 40, width: 450, height: 360 });
});

it("stops at the minimum size without sliding the window", () => {
  expect(resizeRect(rect, "nw", 999, 999, screen)).toEqual({ x: 180, y: 120, width: 320, height: 280 });
});

it("keeps the window on screen", () => {
  expect(moveRect(rect, 5000, -5000, screen)).toEqual({ ...rect, x: 600, y: 0 });
  expect(resizeRect(rect, "se", 5000, 5000, screen)).toEqual({ x: 100, y: 100, width: 900, height: 700 });
  expect(fitRect(rect, { width: 300, height: 200 })).toEqual({ x: 0, y: 0, width: 300, height: 200 });
  const phone = defaultRect({ width: 375, height: 700 });
  expect(phone.x + phone.width).toBeLessThanOrEqual(375);
});
