import { APICallError, RetryError } from "ai";

/** Turns a provider failure into something a student can act on, without leaking details. */
export function describeAiError(error: unknown, fallback = "The tutor couldn't answer. Try again."): string {
  const cause = RetryError.isInstance(error) ? error.lastError : error;
  if (APICallError.isInstance(cause)) {
    if (cause.statusCode === 429) {
      return /per day|\b[RT]PD\b/.test(cause.message)
        ? "BudLearn has used up today's free AI quota. Try again tomorrow."
        : "BudLearn is getting too many requests. Wait a minute, then try again.";
    }
    if (cause.statusCode === 401 || cause.statusCode === 403) {
      return "The AI service rejected BudLearn's key. Check GROQ_API_KEY in the .env file.";
    }
  }
  return fallback;
}
