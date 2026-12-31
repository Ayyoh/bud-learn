import { type BattleSubject, battleSubjects } from "@budlearn/contracts";
import { z } from "zod";
import type { ConfiguredModel } from "../../ai/models.ts";
import { writeStructured } from "../../ai/structured.ts";
import type { Processor } from "../../core/feature.ts";
import { type BattleRepository, type NewQuestion, shuffle } from "./repository.ts";

const BATCH = 10;
const PROMPTS_SHOWN = 40;

/** One is picked for each batch, so questions don't all end up about the same thing. */
const areas: Record<BattleSubject, string[]> = {
  math: ["arithmetic and percentages", "algebra", "geometry", "fractions and ratios", "statistics and probability", "number theory"],
  science: ["biology", "chemistry", "physics", "astronomy", "earth science", "the human body"],
  history: ["ancient civilizations", "the Middle Ages", "exploration and trade", "revolutions", "the 20th century", "inventions"],
  geography: ["capitals and countries", "rivers, mountains and oceans", "climate and weather", "maps", "Asia and Africa", "Europe and the Americas"],
  english: ["grammar", "vocabulary", "punctuation", "literary devices", "classic literature", "word origins"],
  technology: ["computer hardware", "programming basics", "the internet", "online safety", "data and files", "history of computing"],
};

const drafts = z.object({
  questions: z.array(
    z.object({
      question: z.string(),
      // Before the answer, so the model works it out before committing to one.
      explanation: z.string().describe("Teaches why the answer is right, in one or two sentences"),
      options: z.array(z.string()),
      answer: z.string(),
    }),
  ),
});
const verdicts = z.object({
  questions: z.array(
    z.object({
      number: z.number(),
      options: z.array(
        z.object({
          option: z.string(),
          // Before the verdict, so the model works it out first.
          reason: z.string().describe("At most 12 words"),
          right: z.boolean(),
        }),
      ),
    }),
  ),
});

const WRITING = `You write multiple choice questions for quiz battles between students aged 12 to 18.
- Write exactly ${BATCH} questions. Mix easy, medium and hard.
- "options" has 4 different choices of similar length with exactly one right. "answer" repeats the right one word for word.
- Only use facts that are well established and don't change over time. Avoid opinions, records that can be broken and anything disputed.
- Each question can be read and answered within 15 seconds, without paper. Plain text only, no Markdown or LaTeX.
- Never use "all of the above" or "none of the above". Don't repeat a question from the list.`;
const CHECKING = `You check multiple choice questions before students see them. You aren't told which choice is meant to be right.
- Judge every choice by itself, as if it were the only one: is it a correct answer to the question?
- "right" is true for each choice that is correct or could be defended, even when another choice is right too.
- "option" repeats the choice word for word.`;

/**
 * Adds questions to a subject. One model writes them, and another judges every choice
 * without knowing the answer. Only questions with exactly that one right choice are kept.
 */
export function createQuestionProcessor(
  battles: BattleRepository,
  { author, checker }: { author: ConfiguredModel; checker: ConfiguredModel },
): Processor {
  async function write(subject: BattleSubject): Promise<NewQuestion[]> {
    const name = battleSubjects.find(({ key }) => key === subject)?.name ?? subject;
    const area = areas[subject][Math.floor(Math.random() * areas[subject].length)];
    const known = await battles.recentPrompts(subject, PROMPTS_SHOWN);
    const { questions } = await writeStructured(
      author,
      drafts,
      WRITING,
      `Subject: ${name}\nArea: ${area}\nQuestions that exist already:\n${known.map((prompt) => `- ${prompt}`).join("\n")}`,
    );
    const usable = questions.flatMap(({ question, explanation, options, answer }): NewQuestion[] => {
      const [prompt, reason, right] = [question.trim(), explanation.trim(), answer.trim()];
      const choices = options.map((option) => option.trim()).filter(Boolean);
      const distinct = new Set(choices.map((choice) => choice.toLowerCase())).size === choices.length;
      if (!prompt || !reason || choices.length !== 4 || !distinct || !choices.includes(right)) return [];
      // Models tend to put the right choice in the same place.
      return [{ subject, prompt, explanation: reason, options: shuffle(choices), answer: right }];
    });
    if (usable.length === 0) return [];
    const checked = await writeStructured(
      checker,
      verdicts,
      CHECKING,
      usable.map(({ prompt, options }, index) => `${index + 1}. ${prompt}\n${options.map((option) => `- ${option}`).join("\n")}`).join("\n\n"),
    );
    return usable.filter(({ answer, options }, index) => {
      const judged = checked.questions.find(({ number }) => number === index + 1)?.options ?? [];
      const right = judged.filter((verdict) => verdict.right).map(({ option }) => option.trim());
      return judged.length === options.length && right.length === 1 && right[0] === answer;
    });
  }

  return {
    name: "battle questions",
    async runNext() {
      const subject = await battles.takeRequest();
      if (!subject) return false;
      try {
        await battles.addQuestions(await write(subject));
      } catch (error) {
        // Battles go on with the questions there are, and the next one asks again.
        console.error("Writing battle questions failed:", error instanceof Error ? error.message : error);
      }
      return true;
    },
  };
}
