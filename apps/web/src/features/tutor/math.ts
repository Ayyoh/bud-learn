/** Models often write LaTeX as \( \) or \[ \]; the renderer reads only $$. Code is left untouched. */
export function normalizeMath(markdown: string): string {
  return markdown
    .split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/)
    .map((part, index) =>
      index % 2 === 1
        ? part
        : part
            .replace(/\\\[([\s\S]+?)\\\]/g, (_, math: string) => `\n$$\n${math.trim()}\n$$\n`)
            .replace(/\\\((.+?)\\\)/g, (_, math: string) => `$$${math.trim()}$$`),
    )
    .join("");
}
