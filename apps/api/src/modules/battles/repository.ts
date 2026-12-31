import { BATTLE_QUESTIONS, type BattleOutcome, type BattleOverview, type BattleRecord, type BattleSubject } from "@budlearn/contracts";
import { and, asc, count, desc, eq, gt, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Database, Transaction } from "../../infra/db/client.ts";
import {
  battle,
  battleAnswer,
  battlePlayer,
  battleQuestion,
  battleQuestionRequest,
  battleQueue,
  battleRating,
  user,
} from "../../infra/db/schema.ts";
import { starterQuestions } from "./starter.ts";

type Reader = Pick<Transaction, "select">;
export type Waiting = typeof battleQueue.$inferSelect;
export type Player = typeof battlePlayer.$inferSelect & { name: string };
export type Answer = typeof battleAnswer.$inferSelect;
export type Question = Omit<typeof battleQuestion.$inferSelect, "createdAt" | "promptKey">;
export type NewQuestion = Omit<Question, "id">;
export type BattleRow = typeof battle.$inferSelect;

const RECENT = 20;

const keyOf = (prompt: string) =>
  prompt
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+−*/×÷=^-]+/gu, " ")
    .trim();

export function shuffle<T>(items: T[]): T[] {
  return items
    .map((item) => ({ item, order: Math.random() }))
    .sort((a, b) => a.order - b.order)
    .map(({ item }) => item);
}

export function createBattleRepository(db: Database) {
  async function addQuestions(questions: NewQuestion[], to: Pick<Transaction, "insert"> = db): Promise<void> {
    if (questions.length === 0) return;
    await to
      .insert(battleQuestion)
      .values(questions.map((question) => ({ ...question, promptKey: keyOf(question.prompt) })))
      .onConflictDoNothing();
  }

  const questionCount = async (subject: BattleSubject, from: Reader = db) =>
    (await from.select({ count: count() }).from(battleQuestion).where(eq(battleQuestion.subject, subject)))[0]?.count ?? 0;

  return {
    addQuestions,
    questionCount,

    /** Those the players have seen least, in a random order. */
    async chooseQuestions(tx: Transaction, subject: BattleSubject, players: string[]): Promise<string[]> {
      const starters = starterQuestions[subject];
      if ((await questionCount(subject, tx)) < starters.length) {
        await addQuestions(
          starters.map(([prompt, explanation, answer, ...wrong]) => ({
            subject,
            prompt,
            explanation,
            answer,
            options: wrong.length > 0 ? shuffle([answer, ...wrong]) : ["True", "False"],
          })),
          tx,
        );
      }
      const seen = tx
        .select({ questionId: battleAnswer.questionId, times: count().as("times") })
        .from(battleAnswer)
        .where(inArray(battleAnswer.userId, players))
        .groupBy(battleAnswer.questionId)
        .as("seen");
      const rows = await tx
        .select({ id: battleQuestion.id })
        .from(battleQuestion)
        .leftJoin(seen, eq(seen.questionId, battleQuestion.id))
        .where(eq(battleQuestion.subject, subject))
        .orderBy(sql`coalesce(${seen.times}, 0)`, sql`random()`)
        .limit(BATTLE_QUESTIONS);
      return rows.map(({ id }) => id);
    },

    async questions(ids: string[], from: Reader = db): Promise<Map<string, Question>> {
      const rows = await from.select().from(battleQuestion).where(inArray(battleQuestion.id, ids));
      return new Map(rows.map((row) => [row.id, row]));
    },

    recentPrompts: async (subject: BattleSubject, limit: number) =>
      (
        await db
          .select({ prompt: battleQuestion.prompt })
          .from(battleQuestion)
          .where(eq(battleQuestion.subject, subject))
          .orderBy(desc(battleQuestion.createdAt))
          .limit(limit)
      ).map(({ prompt }) => prompt),

    /** How many were asked for since then, and whether this subject has one waiting. */
    async requests(tx: Transaction, subject: BattleSubject, since: Date): Promise<{ recent: number; waiting: boolean }> {
      const rows = await tx.select().from(battleQuestionRequest).where(gt(battleQuestionRequest.createdAt, since));
      return { recent: rows.length, waiting: rows.some((row) => row.subject === subject && !row.takenAt) };
    },

    async requestQuestions(tx: Transaction, subject: BattleSubject): Promise<void> {
      await tx.insert(battleQuestionRequest).values({ subject });
    },

    async takeRequest(): Promise<BattleSubject | null> {
      const next = db
        .select({ id: battleQuestionRequest.id })
        .from(battleQuestionRequest)
        .where(isNull(battleQuestionRequest.takenAt))
        .orderBy(asc(battleQuestionRequest.createdAt))
        .limit(1)
        .for("update", { skipLocked: true });
      const [row] = await db
        .update(battleQuestionRequest)
        .set({ takenAt: new Date() })
        .where(inArray(battleQuestionRequest.id, next))
        .returning({ subject: battleQuestionRequest.subject });
      return row?.subject ?? null;
    },

    async waiting(tx: Transaction, userId: string): Promise<Waiting | null> {
      return (await tx.select().from(battleQueue).where(eq(battleQueue.userId, userId)))[0] ?? null;
    },

    async wait(tx: Transaction, row: Waiting): Promise<void> {
      await tx.insert(battleQueue).values(row).onConflictDoUpdate({ target: battleQueue.userId, set: row });
    },

    async stopWaiting(tx: Transaction, userId: string): Promise<void> {
      await tx.delete(battleQueue).where(eq(battleQueue.userId, userId));
    },

    /** Others waiting for anyone in this subject, with their MMR. */
    opponents: (tx: Transaction, userId: string, subject: BattleSubject, seenSince: Date) =>
      tx
        .select({
          userId: battleQueue.userId,
          timeZone: battleQueue.timeZone,
          joinedAt: battleQueue.joinedAt,
          mmr: sql<number>`coalesce(${battleRating.mmr}, 0)`,
        })
        .from(battleQueue)
        .leftJoin(battleRating, eq(battleRating.userId, battleQueue.userId))
        .where(
          and(
            eq(battleQueue.subject, subject),
            isNull(battleQueue.code),
            ne(battleQueue.userId, userId),
            gt(battleQueue.seenAt, seenSince),
          ),
        ),

    async byCode(tx: Transaction, code: string, seenSince: Date): Promise<Waiting | null> {
      const [row] = await tx
        .select()
        .from(battleQueue)
        .where(and(eq(battleQueue.code, code), gt(battleQueue.seenAt, seenSince)));
      return row ?? null;
    },

    /** Friends who asked this student for a battle and got no answer yet, including those who have left since. */
    challenges: (userId: string) =>
      db
        .select({ personId: battleQueue.userId, code: battleQueue.code, subject: battleQueue.subject, seenAt: battleQueue.seenAt })
        .from(battleQueue)
        .where(and(eq(battleQueue.challengedId, userId), eq(battleQueue.declined, false)))
        .orderBy(asc(battleQueue.joinedAt)),

    async decline(userId: string, code: string): Promise<void> {
      await db
        .update(battleQueue)
        .set({ declined: true })
        .where(and(eq(battleQueue.code, code), eq(battleQueue.challengedId, userId)));
    },

    async mmr(userId: string, from: Reader = db): Promise<number> {
      const [row] = await from.select({ mmr: battleRating.mmr }).from(battleRating).where(eq(battleRating.userId, userId));
      return row?.mmr ?? 0;
    },

    async saveMmr(tx: Transaction, userId: string, mmr: number): Promise<void> {
      await tx
        .insert(battleRating)
        .values({ userId, mmr, best: mmr })
        .onConflictDoUpdate({ target: battleRating.userId, set: { mmr, best: sql`greatest(${battleRating.best}, ${mmr})` } });
    },

    /** Battles between two friends since then that count for MMR. */
    async ratedBetween(tx: Transaction, one: string, other: string, since: Date): Promise<number> {
      const rival = alias(battlePlayer, "rival");
      const [row] = await tx
        .select({ count: count() })
        .from(battle)
        .innerJoin(battlePlayer, and(eq(battlePlayer.battleId, battle.id), eq(battlePlayer.userId, one)))
        .innerJoin(rival, and(eq(rival.battleId, battle.id), eq(rival.userId, other)))
        .where(and(eq(battle.friend, true), eq(battle.rated, true), gt(battle.createdAt, since)));
      return row?.count ?? 0;
    },

    async create(
      tx: Transaction,
      values: typeof battle.$inferInsert,
      players: { userId: string; timeZone: string; mmr: number }[],
    ): Promise<string> {
      const [row] = await tx.insert(battle).values(values).returning({ id: battle.id });
      if (!row) throw new Error("The battle wasn't saved.");
      await tx.insert(battlePlayer).values(
        players.map(({ userId, timeZone, mmr }) => ({
          battleId: row.id,
          userId,
          timeZone,
          mmrBefore: mmr,
          seenAt: values.createdAt,
        })),
      );
      return row.id;
    },

    async activeId(userId: string, from: Reader = db): Promise<string | null> {
      const [row] = await from
        .select({ id: battle.id })
        .from(battle)
        .innerJoin(battlePlayer, eq(battlePlayer.battleId, battle.id))
        .where(and(eq(battlePlayer.userId, userId), isNull(battle.finishedAt)))
        .limit(1);
      return row?.id ?? null;
    },

    /** Makes everything that happens to one battle take turns until the transaction ends. */
    async lock(tx: Transaction, id: string): Promise<BattleRow | null> {
      return (await tx.select().from(battle).where(eq(battle.id, id)).for("update"))[0] ?? null;
    },

    players: (tx: Transaction, battleId: string): Promise<Player[]> =>
      tx
        .select({
          battleId: battlePlayer.battleId,
          userId: battlePlayer.userId,
          timeZone: battlePlayer.timeZone,
          seenAt: battlePlayer.seenAt,
          gaveUp: battlePlayer.gaveUp,
          mmrBefore: battlePlayer.mmrBefore,
          mmrChange: battlePlayer.mmrChange,
          points: battlePlayer.points,
          outcome: battlePlayer.outcome,
          name: user.name,
        })
        .from(battlePlayer)
        .innerJoin(user, eq(user.id, battlePlayer.userId))
        .where(eq(battlePlayer.battleId, battleId))
        // The same order for everyone, so two battles can't wait for each other's players.
        .orderBy(asc(battlePlayer.userId)),

    answers: (tx: Transaction, battleId: string): Promise<Answer[]> =>
      tx.select().from(battleAnswer).where(eq(battleAnswer.battleId, battleId)).orderBy(asc(battleAnswer.position)),

    async show(tx: Transaction, answer: typeof battleAnswer.$inferInsert): Promise<void> {
      await tx.insert(battleAnswer).values(answer).onConflictDoNothing();
    },

    async closeAnswer(
      tx: Transaction,
      { battleId, userId, position }: Answer,
      values: Pick<Answer, "closedAt" | "response" | "correct" | "points">,
    ): Promise<void> {
      await tx
        .update(battleAnswer)
        .set(values)
        .where(and(eq(battleAnswer.battleId, battleId), eq(battleAnswer.userId, userId), eq(battleAnswer.position, position)));
    },

    async updatePlayer(tx: Transaction, { battleId, userId }: Player, values: Partial<typeof battlePlayer.$inferInsert>): Promise<void> {
      await tx
        .update(battlePlayer)
        .set(values)
        .where(and(eq(battlePlayer.battleId, battleId), eq(battlePlayer.userId, userId)));
    },

    async finish(tx: Transaction, id: string, finishedAt: Date, cutShort: boolean): Promise<void> {
      await tx.update(battle).set({ finishedAt, cutShort }).where(eq(battle.id, id));
    },

    async record(userId: string): Promise<BattleRecord> {
      const [rating] = await db.select().from(battleRating).where(eq(battleRating.userId, userId));
      const outcomes = await db
        .select({ outcome: battlePlayer.outcome, count: count() })
        .from(battlePlayer)
        .where(and(eq(battlePlayer.userId, userId), isNotNull(battlePlayer.outcome)))
        .groupBy(battlePlayer.outcome);
      const of = (outcome: BattleOutcome) => outcomes.find((row) => row.outcome === outcome)?.count ?? 0;
      return { mmr: rating?.mmr ?? 0, best: rating?.best ?? 0, wins: of("win"), losses: of("loss"), draws: of("draw") };
    },

    /** How a student's finished battles against each of these others went, those they battled most first. */
    async against(userId: string, others: string[], limit: number): Promise<{ personId: string; wins: number; losses: number; draws: number }[]> {
      const rival = alias(battlePlayer, "rival");
      const of = (outcome: BattleOutcome) => sql<number>`count(*) filter (where ${battlePlayer.outcome} = ${outcome})::int`;
      return db
        .select({ personId: rival.userId, wins: of("win"), losses: of("loss"), draws: of("draw") })
        .from(battlePlayer)
        .innerJoin(rival, and(eq(rival.battleId, battlePlayer.battleId), inArray(rival.userId, others)))
        .where(and(eq(battlePlayer.userId, userId), isNotNull(battlePlayer.outcome)))
        .groupBy(rival.userId)
        .orderBy(desc(count()), asc(rival.userId))
        .limit(limit);
    },

    async recent(userId: string): Promise<BattleOverview["recent"]> {
      const rival = alias(battlePlayer, "rival");
      const rows = await db
        .select({ battle, mine: battlePlayer, rivalPoints: rival.points, rivalName: user.name })
        .from(battle)
        .innerJoin(battlePlayer, and(eq(battlePlayer.battleId, battle.id), eq(battlePlayer.userId, userId)))
        .leftJoin(rival, and(eq(rival.battleId, battle.id), ne(rival.userId, userId)))
        .leftJoin(user, eq(user.id, rival.userId))
        .where(isNotNull(battle.finishedAt))
        .orderBy(desc(battle.finishedAt))
        .limit(RECENT);
      return rows.map(({ battle: { id, subject, friend, rated, finishedAt }, mine, rivalPoints, rivalName }) => ({
        id,
        subject,
        friend,
        rated,
        outcome: mine.outcome ?? "draw",
        points: mine.points,
        mmrChange: mine.mmrChange,
        opponent: rivalName === null ? null : { name: rivalName, points: rivalPoints ?? 0 },
        finishedAt: (finishedAt ?? new Date()).toISOString(),
      }));
    },
  };
}

export type BattleRepository = ReturnType<typeof createBattleRepository>;
