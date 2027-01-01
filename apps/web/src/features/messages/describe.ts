import type { MessagePreview } from "@budlearn/contracts";

/** What a message is, in a few words. */
export function describe({ text, set, extra, picture, deleted }: Omit<MessagePreview, "mine" | "from">): string {
  if (deleted) return "Message deleted";
  if (set) return `${set.score !== null ? `${set.score}% in` : set.kind === "quiz" ? "Quiz:" : "Flashcards:"} ${set.title}`;
  if (extra === "session") return `Study session: ${text}`;
  if (extra) return extra === "answer" ? "Tutor answer" : "Achievement";
  if (picture) return text ? `Picture: ${text}` : "Picture";
  // Only an answer from Bud can be empty, until it is there.
  return text || "Thinking…";
}
