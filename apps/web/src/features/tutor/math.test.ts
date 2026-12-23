import { expect, it } from "vitest";
import { normalizeMath } from "./math";

it("converts LaTeX brackets to dollar math", () => {
  expect(normalizeMath("So \\(x^2\\) is even")).toBe("So $$x^2$$ is even");
  expect(normalizeMath("\\[ a + b \\]")).toBe("\n$$\na + b\n$$\n");
});

it("leaves code, prices and unfinished math alone", () => {
  for (const text of ["`\\(x\\)`", "```\n\\[a\\]\n```", "$5 and $6", "still typing \\(x"]) {
    expect(normalizeMath(text)).toBe(text);
  }
});
