import type { DirectMessage } from "@budlearn/contracts";

/** What a flashcard made from a message starts with. Null for messages without anything to learn in them. */
export function cardFrom({ text, set, extra, session, bud, replyTo, deleted }: DirectMessage): { front: string; back: string } | null {
  if (deleted || set || session || bud === "thinking" || bud === "failed") return null;
  if (extra) return extra.type === "answer" ? { front: extra.question, back: extra.text } : null;
  if (!text) return null;
  // An answer goes on the back of what it answers.
  const question = replyTo && !replyTo.deleted && !replyTo.set && !replyTo.extra ? replyTo.text : "";
  return { front: question.replace(/@bud\b/gi, "").trim(), back: text };
}
