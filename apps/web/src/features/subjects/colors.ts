import type { Subject } from "@budlearn/contracts";

const colors = [
  "bg-sky-400",
  "bg-purple-400",
  "bg-lime-400",
  "bg-orange-400",
  "bg-rose-400",
  "bg-teal-400",
  "bg-amber-300",
  "bg-indigo-400",
];

/** Picks a color from each subject's id, moving on to a free one so that subjects differ while any are left. */
export function subjectColors(subjects: Pick<Subject, "id" | "createdAt">[]): Map<string, string> {
  const chosen = new Map<string, string>();
  // Oldest first, so adding a subject never changes the color of the ones before it.
  const oldestFirst = [...subjects].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  for (const { id } of oldestFirst) {
    const start = [...id].reduce((hash, letter) => (hash * 31 + letter.charCodeAt(0)) % 9973, 7);
    const options = colors.map((_, step) => colors[(start + step) % colors.length] ?? "bg-muted");
    const used = [...chosen.values()];
    chosen.set(id, options.find((color) => !used.includes(color)) ?? options[0] ?? "bg-muted");
  }
  return chosen;
}
