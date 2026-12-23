import { expect, it } from "vitest";
import { safeRedirectPath } from "./redirect";

it.each(["/", "/settings", "/settings?tab=1#theme"])("keeps the internal path %s", (path) => {
  expect(safeRedirectPath(path)).toBe(path);
});

it.each(["https://evil.example", "//evil.example", "/\\evil.example", "/\t/evil.example", "javascript:alert(1)", "", null, 5])(
  "rejects %j",
  (value) => {
    expect(safeRedirectPath(value)).toBeUndefined();
  },
);
