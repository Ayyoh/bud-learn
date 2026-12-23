import { difficulties } from "@budlearn/contracts";
import { z } from "zod";
import type { ConfiguredModel } from "../../ai/models.ts";
import { flashcard } from "../../infra/db/schema.ts";
import {
  filingFields,
  passageField,
  UnusableOutputError,
  type Writer,
  WRITING_RULES,
  writeStructured,
} from "../study/writer.ts";

/** A short document may not hold as many facts as were asked for, so fewer cards are fine. */
const MIN_CARDS = 3;

const deckOutput = z.object({
  ...filingFields,
  cards: z.array(
    z.object({
      front: z.string(),
      back: z.string(),
      difficulty: z.enum(difficulties),
      passage: passageField,
    }),
  ),
});

export function createDeckWriter(model: ConfiguredModel): Writer {
  return async (job, material) => {
    const instructions = `You write flashcards that help a student remember what matters most.
Write up to ${job.count} cards, most important ideas first. Write fewer rather than padding or repeating.
- "front": one specific question or prompt with a single answer. Never a yes or no question, and never a list to recite.
- "back": the answer, as short as possible: a few words, or at most two short sentences.
- "difficulty": easy for basic facts and terms, medium for ideas that need understanding, hard for details or links that are easily confused.
${WRITING_RULES}`;
    const output = await writeStructured(model, deckOutput, instructions, material.prompt);

    const cards = new Map<string, Omit<typeof flashcard.$inferInsert, "setId" | "position">>();
    for (const { front, back, difficulty, passage } of output.cards) {
      const [question, answer] = [front.trim(), back.trim()];
      const key = question.toLowerCase();
      if (!question || !answer || cards.has(key)) continue;
      cards.set(key, { front: question, back: answer, difficulty, origin: material.originOf(passage) });
    }
    const kept = [...cards.values()].slice(0, job.count);
    if (kept.length < MIN_CARDS) throw new UnusableOutputError(`Only ${kept.length} flashcards were usable.`);
    return {
      subject: output.subject,
      topic: output.topic,
      save: async (tx) => {
        await tx.insert(flashcard).values(kept.map((card, position) => ({ ...card, position, setId: job.id })));
      },
    };
  };
}
