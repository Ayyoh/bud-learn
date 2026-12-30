import {
  type AnswerBattle,
  type Battle,
  BATTLE_CODE_LENGTH,
  type BattleOutcome,
  type BattleOverview,
  type BattlePlayer,
  type BattleSearch,
  type BattleSubject,
  type JoinBattle,
  QUESTION_SECONDS,
  RATED_FRIEND_BATTLES,
  RIGHT_POINTS,
  type SearchBattle,
  SPEED_POINTS,
  XP,
} from "@budlearn/contracts";
import { AppError, notFound } from "../../core/errors.ts";
import type { Database, Transaction } from "../../infra/db/client.ts";
import { lockStudent } from "../../infra/db/locks.ts";
import type { PictureService } from "../pictures/index.ts";
import type { RewardService } from "../rewards/index.ts";
import type { ShopService } from "../shop/index.ts";
import { mmrChange } from "./rating.ts";
import type { Answer, BattleRepository, BattleRow, Player, Question } from "./repository.ts";

const SECOND = 1000;
const DAY = 24 * 60 * 60 * SECOND;
/** Someone who stops asking has closed the page. A friend may have to leave it to send the code, so they get longer. */
const SEARCH_ALIVE = 10 * SECOND;
const CODE_ALIVE = 2 * 60 * SECOND;
/** After this long without a sign of life, a player has left the battle. */
const LEFT_AFTER = 45 * SECOND;
/** Time to see who the opponent is. */
const COUNTDOWN = 5 * SECOND;
/** To read why an answer was right, on average for each question. */
const READING = 15 * SECOND;
/** For answers that were sent in time but arrive late. */
const GRACE = 2 * SECOND;
/** The furthest apart two players' MMR can be, and how that widens for every second one of them waits. */
const MMR_WINDOW = { start: 100, perSecond: 10, anyoneAfter: 40 };
/** Enough that players rarely see the same question twice. */
const ENOUGH_QUESTIONS = 200;
/** Each takes two AI requests, which the tutor and quizzes need too. */
const QUESTION_REQUESTS_A_DAY = 8;
/** Without those that look alike, such as 0 and O. */
const CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

const newCode = () =>
  Array.from(crypto.getRandomValues(new Uint32Array(BATTLE_CODE_LENGTH)), (value) => CODE_LETTERS[value % CODE_LETTERS.length]).join("");

interface BattleDependencies {
  db: Pick<Database, "transaction">;
  battles: BattleRepository;
  rewards: RewardService;
  shop: ShopService;
  pictures: PictureService;
}

/** A battle as it is while its row is locked. */
interface Situation {
  battle: BattleRow;
  players: Player[];
  answers: Answer[];
}

const answersOf = ({ answers }: Situation, { userId }: Player) => answers.filter((answer) => answer.userId === userId);
const closedOf = (situation: Situation, player: Player) => answersOf(situation, player).filter(({ closedAt }) => closedAt);
const pointsOf = (situation: Situation, player: Player) =>
  answersOf(situation, player).reduce((sum, { points }) => sum + points, 0);
const closesAt = ({ endsAt }: BattleRow, { shownAt }: Answer) =>
  Math.min(endsAt.getTime(), shownAt.getTime() + QUESTION_SECONDS * SECOND);

export function createBattleService({ db, battles, rewards, shop, pictures }: BattleDependencies) {
  async function read(tx: Transaction, id: string): Promise<Situation | null> {
    const battle = await battles.lock(tx, id);
    return battle && { battle, players: await battles.players(tx, id), answers: await battles.answers(tx, id) };
  }

  /** Records who won, moves MMR and gives both their XP. */
  async function finish(tx: Transaction, situation: Situation, quitter: Player | null, now: Date): Promise<void> {
    const { battle, players } = situation;
    const outcomeOf = (player: Player, rival: Player | undefined): BattleOutcome => {
      if (!rival) return "win";
      if (quitter) return quitter === player ? "loss" : "win";
      const lead = pointsOf(situation, player) - pointsOf(situation, rival);
      return lead > 0 ? "win" : lead < 0 ? "loss" : "draw";
    };
    for (const player of players) {
      const rival = players.find((other) => other !== player);
      const outcome = outcomeOf(player, rival);
      const change = battle.rated && rival ? mmrChange(player.mmrBefore, rival.mmrBefore, outcome) : 0;
      await battles.updatePlayer(tx, player, { outcome, mmrChange: change, points: pointsOf(situation, player) });
      if (battle.rated && rival) await battles.saveMmr(tx, player.userId, player.mmrBefore + change);
      const right = answersOf(situation, player).filter(({ correct }) => correct);
      await rewards.award(
        tx,
        player.userId,
        player.timeZone,
        right.map(({ questionId }) => ({ kind: "answer", id: questionId, xp: XP.rightAnswer, counts: "rightAnswers" })),
        now,
      );
    }
    await battles.finish(tx, battle.id, now, quitter !== null || players.length < 2);
  }

  /** Brings a battle up to date with the clock, and ends it when it is over. Nothing else has to watch over it. */
  async function settle(tx: Transaction, id: string, now: Date): Promise<Situation | null> {
    const situation = await read(tx, id);
    if (!situation || situation.battle.finishedAt) return situation;
    const { battle, players, answers } = situation;
    for (const answer of answers) {
      if (answer.closedAt || now.getTime() < closesAt(battle, answer) + GRACE) continue;
      const missed = { closedAt: now, response: null, correct: false, points: 0 };
      await battles.closeAnswer(tx, answer, missed);
      Object.assign(answer, missed);
    }
    const isDone = (player: Player) => closedOf(situation, player).length >= battle.questionIds.length;
    const gone = players.filter((player) => !isDone(player) && now.getTime() - player.seenAt.getTime() > LEFT_AFTER);
    // When both are gone, points decide once the time is up.
    const quitter = players.find(({ gaveUp }) => gaveUp) ?? (gone.length === 1 ? gone[0] : undefined) ?? null;
    if (!quitter && players.length === 2 && !players.every(isDone) && now < battle.endsAt) return situation;
    await finish(tx, situation, quitter, now);
    return read(tx, id);
  }

  /** The student's battle that isn't over yet. */
  async function active(tx: Transaction, userId: string, now: Date): Promise<string | null> {
    const id = await battles.activeId(userId, tx);
    return id && !(await settle(tx, id, now))?.battle.finishedAt ? id : null;
  }

  async function start(
    tx: Transaction,
    { subject, friend, rated }: { subject: BattleSubject; friend: boolean; rated: boolean },
    players: { userId: string; timeZone: string }[],
    now: Date,
  ): Promise<string> {
    const userIds = players.map(({ userId }) => userId);
    const questionIds = await battles.chooseQuestions(tx, subject, userIds);
    const startsAt = new Date(now.getTime() + COUNTDOWN);
    const id = await battles.create(
      tx,
      {
        subject,
        friend,
        rated,
        questionIds,
        createdAt: now,
        startsAt,
        endsAt: new Date(startsAt.getTime() + questionIds.length * (QUESTION_SECONDS * SECOND + READING)),
      },
      await Promise.all(players.map(async (player) => ({ ...player, mmr: await battles.mmr(player.userId, tx) }))),
    );
    await battles.stopWaiting(tx, ...userIds);
    if ((await battles.questionCount(subject, tx)) < ENOUGH_QUESTIONS) {
      const { recent, waiting } = await battles.requests(tx, subject, new Date(now.getTime() - DAY));
      if (!waiting && recent < QUESTION_REQUESTS_A_DAY) await battles.requestQuestions(tx, subject);
    }
    return id;
  }

  /** What one player may know. Never the answer to a question that is still open. */
  async function view(situation: Situation, userId: string, questions: Map<string, Question>, now: Date): Promise<Battle> {
    const { battle, players } = situation;
    const me = players.find((player) => player.userId === userId);
    if (!me) throw notFound();
    const show = async (player: Player): Promise<BattlePlayer> => {
      const [look, own] = await Promise.all([shop.look(player.userId), pictures.list(player.userId)]);
      return {
        name: player.name,
        look,
        pictures: own,
        mmr: player.mmrBefore,
        points: pointsOf(situation, player),
        marks: closedOf(situation, player).map(({ correct }) => correct),
      };
    };
    const rival = players.find((player) => player !== me);
    const open = battle.finishedAt ? undefined : answersOf(situation, me).find(({ closedAt }) => !closedAt);
    const question = open && questions.get(open.questionId);
    return {
      id: battle.id,
      subject: battle.subject,
      friend: battle.friend,
      rated: battle.rated,
      now: now.toISOString(),
      startsAt: battle.startsAt.toISOString(),
      endsAt: battle.endsAt.toISOString(),
      me: await show(me),
      opponent: rival ? await show(rival) : null,
      question:
        open && question
          ? {
              position: open.position,
              prompt: question.prompt,
              options: question.options,
              closesAt: new Date(closesAt(battle, open)).toISOString(),
            }
          : null,
      answers: closedOf(situation, me).flatMap(({ questionId, response, correct, points }) => {
        const asked = questions.get(questionId);
        if (!asked) return [];
        const { prompt, options, answer, explanation } = asked;
        return [{ prompt, options, response, correctAnswer: answer, correct, explanation, points }];
      }),
      result: me.outcome && { outcome: me.outcome, mmrChange: me.mmrChange, cutShort: battle.cutShort },
    };
  }

  /** Does something in a battle on behalf of one of its players, and returns how it stands after that. */
  async function act(
    userId: string,
    id: string,
    now: Date,
    change?: (tx: Transaction, situation: Situation, me: Player) => Promise<void>,
  ): Promise<Battle> {
    const [situation, questions] = await db.transaction(async (tx) => {
      const before = await read(tx, id);
      const me = before?.players.find((player) => player.userId === userId);
      if (!before || !me) throw notFound();
      let current: Situation | null = before;
      if (!before.battle.finishedAt) {
        await battles.updatePlayer(tx, me, { seenAt: now });
        current = await settle(tx, id, now);
        if (change && current && !current.battle.finishedAt) {
          await change(tx, current, me);
          current = await settle(tx, id, now);
        }
      }
      if (!current) throw notFound();
      return [current, await battles.questions(current.battle.questionIds, tx)] as const;
    });
    return view(situation, userId, questions, now);
  }

  /** Finding an opponent happens one request at a time, so nobody is put into two battles. */
  const matching = <T>(work: (tx: Transaction) => Promise<T>) =>
    db.transaction(async (tx) => {
      await lockStudent(tx, "everyone", "battles");
      return work(tx);
    });

  return {
    record: (userId: string) => battles.record(userId),

    async overview(userId: string, now = new Date()): Promise<BattleOverview> {
      const activeId = await db.transaction((tx) => active(tx, userId, now));
      const [record, recent] = await Promise.all([battles.record(userId), battles.recent(userId)]);
      return { record, activeId, recent };
    },

    /** Looks for an opponent, or waits for a friend. Asked again and again until there is a battle. */
    search: (userId: string, { subject, friend, timeZone }: SearchBattle, now = new Date()): Promise<BattleSearch> =>
      matching(async (tx) => {
        const battleId = await active(tx, userId, now);
        if (battleId) return { battleId, code: null };
        const before = await battles.waiting(tx, userId);
        const same = before?.subject === subject && (before.code !== null) === friend ? before : null;
        const me = {
          userId,
          subject,
          timeZone,
          code: friend ? (same?.code ?? newCode()) : null,
          // Waiting only counts while they were there.
          joinedAt: same && now.getTime() - same.seenAt.getTime() < SEARCH_ALIVE ? same.joinedAt : now,
          seenAt: now,
        };
        await battles.wait(tx, me);
        if (friend) return { battleId: null, code: me.code };

        const mmr = await battles.mmr(userId, tx);
        const reachable = (await battles.opponents(tx, userId, subject, new Date(now.getTime() - SEARCH_ALIVE)))
          .map((other) => ({
            ...other,
            apart: Math.abs(other.mmr - mmr),
            waited: (now.getTime() - Math.min(me.joinedAt.getTime(), other.joinedAt.getTime())) / SECOND,
          }))
          .filter(
            ({ apart, waited }) =>
              waited >= MMR_WINDOW.anyoneAfter || apart <= MMR_WINDOW.start + MMR_WINDOW.perSecond * waited,
          )
          .sort((a, b) => a.apart - b.apart);
        const [opponent] = reachable;
        if (!opponent) return { battleId: null, code: null };
        return { battleId: await start(tx, { subject, friend: false, rated: true }, [me, opponent], now), code: null };
      }),

    /** Returns the battle if someone was found just before. */
    leave: (userId: string, now = new Date()): Promise<string | null> =>
      matching(async (tx) => {
        await battles.stopWaiting(tx, userId);
        return active(tx, userId, now);
      }),

    join: (userId: string, { code, timeZone }: JoinBattle, now = new Date()): Promise<string> =>
      matching(async (tx) => {
        if (await active(tx, userId, now)) throw new AppError("conflict", "Finish the battle you are in first.");
        const host = await battles.byCode(tx, code, new Date(now.getTime() - CODE_ALIVE));
        if (!host) throw notFound("That code isn't open. Ask your friend to keep the battle page open, and check the code.");
        if (host.userId === userId) throw new AppError("bad_request", "This is your own code. Send it to a friend.");
        const played = await battles.ratedBetween(tx, userId, host.userId, new Date(now.getTime() - DAY));
        const rated = played < RATED_FRIEND_BATTLES;
        return start(tx, { subject: host.subject, friend: true, rated }, [host, { userId, timeZone }], now);
      }),

    find: (userId: string, id: string, now = new Date()) => act(userId, id, now),

    /** Shows the next question, which starts its clock. Shows the same one again if it is still open. */
    next: (userId: string, id: string, now = new Date()) =>
      act(userId, id, now, async (tx, situation, me) => {
        const { battle } = situation;
        const position = answersOf(situation, me).length;
        const questionId = battle.questionIds[position];
        const isOpen = answersOf(situation, me).some(({ closedAt }) => !closedAt);
        if (now < battle.startsAt || isOpen || !questionId) return;
        await battles.show(tx, { battleId: id, userId, position, questionId, shownAt: now });
      }),

    /** Checks an answer. One that comes twice or too late changes nothing. */
    answer: (userId: string, id: string, { position, response }: AnswerBattle, now = new Date()) =>
      act(userId, id, now, async (tx, situation, me) => {
        const open = answersOf(situation, me).find((answer) => answer.position === position && !answer.closedAt);
        if (!open) return;
        const question = (await battles.questions([open.questionId], tx)).get(open.questionId);
        if (!question?.options.includes(response)) throw new AppError("bad_request", "Choose one of the answers.");
        const correct = response === question.answer;
        const left = Math.max(0, 1 - (now.getTime() - open.shownAt.getTime()) / (QUESTION_SECONDS * SECOND));
        const points = correct ? RIGHT_POINTS + Math.round(SPEED_POINTS * left) : 0;
        await battles.closeAnswer(tx, open, { closedAt: now, response, correct, points });
      }),

    giveUp: (userId: string, id: string, now = new Date()) =>
      act(userId, id, now, (tx, _situation, me) => battles.updatePlayer(tx, me, { gaveUp: true })),
  };
}

export type BattleService = ReturnType<typeof createBattleService>;
