import { z } from "zod";
import { personSchema, usernameSchema } from "./friends.ts";
import { idSchema } from "./ids.ts";
import { picturesSchema } from "./pictures.ts";
import { timeZoneSchema } from "./progress.ts";
import { lookSchema } from "./shop.ts";

// Quiz battles between two students, and the ranks they are played for.

export const battleSubjects = [
  { key: "math", name: "Math" },
  { key: "science", name: "Science" },
  { key: "history", name: "History" },
  { key: "geography", name: "Geography" },
  { key: "english", name: "English" },
  { key: "technology", name: "Technology" },
] as const;
export type BattleSubject = (typeof battleSubjects)[number]["key"];
export const battleSubjectSchema = z.enum(battleSubjects.map(({ key }) => key));

export const BATTLE_QUESTIONS = 7;
export const QUESTION_SECONDS = 20;
/** A right answer brings 100 points, and up to this many more for being fast. */
export const SPEED_POINTS = 50;
export const RIGHT_POINTS = 100;

/** The most MMR one battle can move. */
export const MAX_MMR_CHANGE = 20;
/** Battles against the same friend that count for MMR in 24 hours. */
export const RATED_FRIEND_BATTLES = 5;

export const RANK_SIZE = 100;
/** Lowest first, each RANK_SIZE above the one before. MMR goes on without a limit in the last. */
export const ranks = [
  { key: "novice", name: "Novice" },
  { key: "apprentice", name: "Apprentice" },
  { key: "explorer", name: "Explorer" },
  { key: "thinker", name: "Thinker" },
  { key: "adept", name: "Adept" },
  { key: "expert", name: "Expert" },
  { key: "master", name: "Master" },
  { key: "virtuoso", name: "Virtuoso" },
  { key: "sage", name: "Sage" },
  { key: "luminary", name: "Luminary" },
] as const;
export type Rank = (typeof ranks)[number];
export type RankKey = Rank["key"];

/** Each rank but the last is split into this many, lowest first. */
export const divisions = ["I", "II", "III"] as const;

/** The rank and division for an MMR, and what comes after it. */
export function rankOf(mmr: number) {
  const index = Math.min(ranks.length - 1, Math.floor(Math.max(0, mmr) / RANK_SIZE));
  const isLast = index === ranks.length - 1;
  const division = isLast ? 0 : Math.floor(((Math.max(0, mmr) % RANK_SIZE) * divisions.length) / RANK_SIZE);
  /** Counts divisions from the very first one. */
  const step = index * divisions.length + division;
  return {
    index,
    rank: ranks[index] ?? ranks[0],
    step,
    /** 1 to 3, or null in the last rank. */
    division: isLast ? null : division + 1,
    name: stepName(step),
    from: stepStart(step),
    next: isLast ? null : { name: stepName(step + 1), from: stepStart(step + 1) },
  };
}
const stepStart = (step: number) => Math.ceil((step * RANK_SIZE) / divisions.length);
function stepName(step: number): string {
  const index = Math.floor(step / divisions.length);
  const name = ranks[index]?.name ?? "";
  return index === ranks.length - 1 ? name : `${name} ${divisions[step % divisions.length]}`;
}

const total = z.number().int();
export const battleOutcomeSchema = z.enum(["win", "loss", "draw"]);
export type BattleOutcome = z.infer<typeof battleOutcomeSchema>;

export const searchBattleSchema = z.object({
  subject: battleSubjectSchema,
  /** Waits for a friend with a code rather than for anyone. */
  friend: z.boolean(),
  /** Challenges this friend, who is asked on whatever page they are. Nobody else can use the code then. */
  challenge: usernameSchema.optional(),
  timeZone: timeZoneSchema,
});
export type SearchBattle = z.infer<typeof searchBattleSchema>;
export const battleSearchSchema = z.object({
  /** Set once someone was found. */
  battleId: idSchema.nullable(),
  code: z.string().nullable(),
  /** Whether the challenged friend said no. */
  declined: z.boolean(),
});
export type BattleSearch = z.infer<typeof battleSearchSchema>;

/** Friends who are waiting for the student right now. */
export const challengeListSchema = z.array(z.object({ code: z.string(), subject: battleSubjectSchema, from: personSchema }));
export type Challenge = z.infer<typeof challengeListSchema>[number];

export const BATTLE_CODE_LENGTH = 6;
export const joinBattleSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .length(BATTLE_CODE_LENGTH, `A battle code has ${BATTLE_CODE_LENGTH} letters and numbers.`),
  timeZone: timeZoneSchema,
});
export type JoinBattle = z.infer<typeof joinBattleSchema>;
export const battleRefSchema = z.object({ battleId: idSchema.nullable() });

export const answerBattleSchema = z.object({ position: total.min(0), response: z.string().max(300) });
export type AnswerBattle = z.infer<typeof answerBattleSchema>;

const battlePlayerSchema = z.object({
  name: z.string(),
  look: lookSchema,
  pictures: picturesSchema,
  /** Before this battle. */
  mmr: total,
  points: total,
  /** Whether each finished question was right, in order. */
  marks: z.array(z.boolean()),
  /** Whether they have answered the open question. How well shows once both have. */
  answered: z.boolean(),
});
export type BattlePlayer = z.infer<typeof battlePlayerSchema>;

export const battleSchema = z.object({
  id: idSchema,
  subject: battleSubjectSchema,
  friend: z.boolean(),
  /** Whether it changes MMR. */
  rated: z.boolean(),
  /** The server's time, which all others here go by. */
  now: z.iso.datetime(),
  /** When the next question opens for both. Null while one is open, and at the end. */
  nextAt: z.iso.datetime().nullable(),
  me: battlePlayerSchema,
  /** Null when their account is gone. */
  opponent: battlePlayerSchema.nullable(),
  /** The same one for both players at the same time. */
  question: z
    .object({
      position: total,
      prompt: z.string(),
      options: z.array(z.string()),
      closesAt: z.iso.datetime(),
      /** What the student answered, while the other is still thinking. */
      response: z.string().nullable(),
    })
    .nullable(),
  /** The student's own finished questions, with what they can learn from them. */
  answers: z.array(
    z.object({
      prompt: z.string(),
      options: z.array(z.string()),
      /** Null when time ran out. */
      response: z.string().nullable(),
      correctAnswer: z.string(),
      correct: z.boolean(),
      explanation: z.string(),
      points: total,
    }),
  ),
  result: z
    .object({
      outcome: battleOutcomeSchema,
      mmrChange: total,
      /** Someone gave up or left before the end. */
      cutShort: z.boolean(),
    })
    .nullable(),
  /** The username of the opponent, once it is over and when they are a friend who can be challenged again. */
  rematch: z.string().nullable(),
});
export type Battle = z.infer<typeof battleSchema>;

export const battleRecordSchema = z.object({ mmr: total, best: total, wins: total, losses: total, draws: total });
export type BattleRecord = z.infer<typeof battleRecordSchema>;

export const battleOverviewSchema = z.object({
  record: battleRecordSchema,
  /** One that is still going on. */
  activeId: idSchema.nullable(),
  /** Newest first. */
  recent: z.array(
    z.object({
      id: idSchema,
      subject: battleSubjectSchema,
      friend: z.boolean(),
      rated: z.boolean(),
      outcome: battleOutcomeSchema,
      points: total,
      mmrChange: total,
      opponent: z.object({ name: z.string(), points: total }).nullable(),
      finishedAt: z.iso.datetime(),
    }),
  ),
});
export type BattleOverview = z.infer<typeof battleOverviewSchema>;
