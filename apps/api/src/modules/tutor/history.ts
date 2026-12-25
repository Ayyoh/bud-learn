import type { StoredMessage } from "./repository.ts";

// Groq's free plan allows 8,000 tokens a minute, including the reply. Roughly four characters make a token.
// The rest of the room is for the instructions, document passages, and a second step after a search.
export const HISTORY_MAX_CHARS = 6_000;
const KEEP_AFTER_SUMMARY_CHARS = 3_000;
const ALWAYS_KEEP = 2;

/** Splits off the newest messages that fit; at least `minimum` are kept whatever their size. */
function splitRecent<T extends { content: string }>(messages: T[], maxChars: number, minimum: number) {
  let size = 0;
  let start = messages.length;
  while (start > 0) {
    const next = messages[start - 1]?.content.length ?? 0;
    if (messages.length - start >= minimum && size + next > maxChars) break;
    size += next;
    start--;
  }
  return { older: messages.slice(0, start), recent: messages.slice(start) };
}

/** What the tutor sees. Normally everything unsummarized; trimmed if a summary is overdue. */
export function recentHistory(messages: StoredMessage[]): StoredMessage[] {
  return splitRecent(messages, HISTORY_MAX_CHARS, 1).recent;
}

/** Older messages to fold into the summary, or an empty list while the history is still short. */
export function messagesToSummarize(messages: StoredMessage[]): StoredMessage[] {
  const total = messages.reduce((sum, { content }) => sum + content.length, 0);
  return total > HISTORY_MAX_CHARS ? splitRecent(messages, KEEP_AFTER_SUMMARY_CHARS, ALWAYS_KEEP).older : [];
}
