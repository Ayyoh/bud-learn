/**
 * Math between single dollar signs, told apart from prices: no space just inside either sign, and no digit after
 * the closing one. So "$x^2$" matches, but "$5 and $10" and "$5-$10" don't.
 */
const SINGLE_DOLLAR_MATH = /(?<![\\$\w])\$(?![\s$])([^$\n]+?)(?<![\s\\])\$(?![\d$])/g;

/** Models often write LaTeX as $ $, \( \) or \[ \]; the renderer reads only $$. Code is left untouched. */
export function normalizeMath(markdown: string): string {
  return markdown
    .split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/)
    .map((part, index) =>
      index % 2 === 1
        ? part
        : part
            .replace(SINGLE_DOLLAR_MATH, (_, math: string) => `$$${math}$$`)
            .replace(/\\\[([\s\S]+?)\\\]/g, (_, math: string) => `\n$$\n${math.trim()}\n$$\n`)
            .replace(/\\\((.+?)\\\)/g, (_, math: string) => `$$${math.trim()}$$`),
    )
    .join("");
}
