import { generateText, NoObjectGeneratedError, Output } from "ai";
import type { z } from "zod";
import type { ConfiguredModel } from "./models.ts";

/** With the longest prompt this stays inside Groq's 8,000 tokens a minute. */
const MAX_OUTPUT_TOKENS = 4200;
/** Waits as long as Groq asks when the minute's tokens run out. */
const MAX_RETRIES = 4;

/** The model answered, but not with something usable. Asking again usually helps. */
export class UnusableOutputError extends Error {}

export async function writeStructured<T extends z.ZodType>(
  model: ConfiguredModel,
  schema: T,
  instructions: string,
  prompt: string,
  maxRetries = MAX_RETRIES,
): Promise<z.output<T>> {
  try {
    const { output } = await generateText({
      ...model,
      instructions,
      prompt,
      output: Output.object({ schema }),
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      maxRetries,
    });
    return output as z.output<T>;
  } catch (error) {
    if (NoObjectGeneratedError.isInstance(error)) throw new UnusableOutputError(error.message);
    throw error;
  }
}
