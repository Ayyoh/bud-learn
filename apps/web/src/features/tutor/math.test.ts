import { expect, it } from "vitest";
import { normalizeMath } from "./math";

it("converts LaTeX brackets to dollar math", () => {
  expect(normalizeMath("So \\(x^2\\) is even")).toBe("So $$x^2$$ is even");
  expect(normalizeMath("\\[ a + b \\]")).toBe("\n$$\na + b\n$$\n");
});

it("reads single dollar signs around math", () => {
  expect(normalizeMath("Multiply $136 \\times 54$, then $x$.")).toBe("Multiply $$136 \\times 54$$, then $$x$$.");
  expect(normalizeMath("What is $136$ and $54$?")).toBe("What is $$136$$ and $$54$$?");
});

it("leaves code, prices and unfinished math alone", () => {
  const prices = ["$5 and $6", "$5-$10", "Just $5.", "\\$5 or 6\\$"];
  const others = ["`\\(x\\)`", "`$x$`", "```\n\\[a\\]\n```", "$$x$$ and $$y$$", "still typing \\(x"];
  for (const text of [...prices, ...others]) {
    expect(normalizeMath(text)).toBe(text);
  }
});
