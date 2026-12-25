import { apiErrorSchema } from "@budlearn/contracts";

/** The chat hook reports a refused request as its raw body, and a failed reply as plain text. */
export function chatErrorMessage(error: Error): string {
  if (error instanceof TypeError) return "We couldn't reach BudLearn. Check your connection and try again.";
  try {
    return apiErrorSchema.parse(JSON.parse(error.message)).error.message;
  } catch {
    return /^The (tutor|AI service)/.test(error.message) ? error.message : "The tutor couldn't answer. Try again.";
  }
}
