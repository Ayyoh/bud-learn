const CITATION = /\[(\d{1,3}(?:\s*,\s*\d{1,3})*)\]/g;

/** Some models write 【2†L1-L4】 however they are asked. Rewrites those as [2]. */
export function normalizeCitations(text: string): string {
  return text.replace(/【(\d{1,3})[^】]*】/g, "[$1]");
}

/** Splits text into plain strings and the numbers cited between them. */
export function splitCitations(text: string): (string | number[])[] {
  const parts: (string | number[])[] = [];
  let end = 0;
  for (const match of text.matchAll(CITATION)) {
    if (match.index > end) parts.push(text.slice(end, match.index));
    parts.push((match[1] ?? "").split(",").map(Number));
    end = match.index + match[0].length;
  }
  if (end < text.length) parts.push(text.slice(end));
  return parts;
}

export function citedNumbers(text: string): Set<number> {
  return new Set(splitCitations(text).flatMap((part) => (typeof part === "string" ? [] : part)));
}
