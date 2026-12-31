import {
  type AnswerBattle,
  type Battle,
  BATTLE_CODE_LENGTH,
  type BattleOutcome,
  type BattleOverview,
  type BattlePlayer,
  type BattleSearch,
  type BattleSubject,
  type Challenge,
  type JoinBattle,
  QUESTION_SECONDS,
  rankOf,
  RATED_FRIEND_BATTLES,
  RIGHT_POINTS,
  type SearchBattle,
  SPEED_POINTS,
  XP,
} from "@budlearn/contracts";
import { AppError, notFound } from "../../core/errors.ts";
import type { Database, Transaction } from "../../infra/db/client.ts";
import { lockStudent } from "../../infra/db/locks.ts";
import type { FriendService } from "../friends/index.ts";
import type { NotificationService } from "../notifications/index.ts";
import type { PictureService } from "../pictures/index.ts";
import type { PeopleService } from "../people/index.ts";
import type { RewardService } from "../rewards/index.ts";
import type { ShopService } from "../shop/index.ts";
import { mmrChange } from "./rating.ts";
import type { Answer, BattleRepository, BattleRow, Player, Question, Waiting } from "./repository.ts";

const SECOND = 1000;
const DAY = 24 * 60 * 60 * SECOND;
/** Someone who stops asking has closed the page. A friend may have to leave it to send the code, so they get longer. */
const SEARCH_ALIVE = 10 * SECOND;
const CODE_ALIVE = 2 * 60 * SECOND;
/** After this long without a sign of life, a player has left the battle. */
const LEFT_AFTER = 45 * SECOND;
/** Time to see who the opponent is. */
const COUNTDOWN = 5 * SECOND;
/** Between two questions, to see what was right. The end shows all explanations again. */
const REVEAL = 3 * SECOND;
/** For answers that were sent in time but arrive late. */
const GRACE = SECOND;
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
  friends: FriendService;
  people: PeopleService;
  notifications: NotificationService;
}

/** A battle as it is while its row is locked. */
interface Situation {
  battle: BattleRow;
  players: Player[];
  answers: Answer[];
}

const answersOf = ({ answers }: Situation, { userId }: Player) => answers.filter((answer) => answer.userId === userId);
const pointsOf = (situation: Situation, player: Player) =>
  answersOf(situation, player).reduce((sum, { points }) => sum + points, 0);
const closesAt = ({ shownAt }: Answer) => shownAt.getTime() + QUESTION_SECONDS * SECOND;

/** How many questions both players have finished. */
function roundsOver({ battle, players, answers }: Situation): number {
  const over = battle.questionIds.findIndex(
    (_, position) => answers.filter((answer) => answer.position === position && answer.closedAt).length < players.length,
  );
  return over < 0 ? battle.questionIds.length : over;
}
/** When a question opens: once both have finished the one before, with a moment to see how it went. */
function opensAt({ battle, answers }: Situation, position: number): number {
  if (position === 0) return battle.startsAt.getTime();
  const before = answers.filter((answer) => answer.position === position - 1);
  return Math.max(...before.map(({ closedAt }) => closedAt?.getTime() ?? Infinity)) + REVEAL;
}

export function createBattleService({ db, battles, rewards, shop, pictures, friends, people, notifications }: BattleDependencies) {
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
      const mmr = player.mmrBefore + change;
      if (battle.rated && rival) await battles.saveMmr(tx, player.userId, mmr);
      if (rankOf(mmr).step > rankOf(player.mmrBefore).step) await notifications.reached(tx, player.userId, "rank_up", String(mmr));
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

  /**
   * Opens every question for both players at once, and closes those whose time is up. Goes by the times things should have
   * happened, so it makes no difference who asks, or when.
   */
  async function advance(tx: Transaction, situation: Situation, now: Date): Promise<void> {
    const { battle, players, answers } = situation;
    for (let position = roundsOver(situation); position < battle.questionIds.length; position += 1) {
      const shownAt = new Date(opensAt(situation, position));
      const questionId = battle.questionIds[position];
      if (!questionId || now < shownAt) return;
      for (const { userId } of players) {
        if (answers.some((answer) => answer.userId === userId && answer.position === position)) continue;
        const opened = { battleId: battle.id, userId, position, questionId, shownAt, closedAt: null, response: null, correct: false, points: 0 };
        await battles.show(tx, opened);
        answers.push(opened);
      }
      for (const answer of answers) {
        const deadline = closesAt(answer) + GRACE;
        if (answer.closedAt || now.getTime() < deadline) continue;
        const missed = { closedAt: new Date(deadline), response: null, correct: false, points: 0 };
        await battles.closeAnswer(tx, answer, missed);
        Object.assign(answer, missed);
      }
      if (roundsOver(situation) <= position) return;
    }
  }

  /** Brings a battle up to date with the clock, and ends it when it is over. Nothing else has to watch over it. */
  async function settle(tx: Transaction, id: string, now: Date): Promise<Situation | null> {
    const situation = await read(tx, id);
    if (!situation || situation.battle.finishedAt) return situation;
    const { battle, players } = situation;
    if (players.length === 2) await advance(tx, situation, now);
    const isOver = roundsOver(situation) >= battle.questionIds.length;
    const gone = isOver ? [] : players.filter((player) => now.getTime() - player.seenAt.getTime() > LEFT_AFTER);
    // When both are gone, the questions run out and points decide.
    const quitter = players.find(({ gaveUp }) => gaveUp) ?? (gone.length === 1 ? gone[0] : undefined) ?? null;
    if (!quitter && players.length === 2 && !isOver) return situation;
    await finish(tx, situation, quitter, now);
    return read(tx, id);
  }

  /** The student's battle that isn't over yet. */
  async function active(tx: Transaction, userId: string, now: Date): Promise<string | null> {
    const id = await battles.activeId(userId, tx);
    return id && !(await settle(tx, id, now))?.battle.finishedAt ? id : null;
  }

  /**
   * Ends a student's wait. A friend they challenged who never answered is told they missed it; one who is in the battle
   * that comes of it, or said no, isn't.
   */
  async function stopWaiting(tx: Transaction, userId: string, joined: string[] = []): Promise<void> {
    const waiting = await battles.waiting(tx, userId);
    if (!waiting) return;
    await battles.stopWaiting(tx, userId);
    if (!waiting.challengedId || !joined.includes(waiting.challengedId)) await tellMissed(tx, waiting);
  }

  async function tellMissed(tx: Transaction, { userId, challengedId, declined, subject, seenAt }: Waiting): Promise<void> {
    if (!challengedId || declined || !(await friends.areFriends(userId, challengedId, tx))) return;
    // Trying again and again is still one piece of news.
    await notifications.remove(tx, challengedId, userId, "challenge_missed");
    await notifications.add(tx, { userId: challengedId, actorId: userId, kind: "challenge_missed", detail: subject, at: seenAt });
  }

  async function start(
    tx: Transaction,
    { subject, friend, rated }: { subject: BattleSubject; friend: boolean; rated: boolean },
    players: { userId: string; timeZone: string }[],
    now: Date,
  ): Promise<string> {
    const userIds = players.map(({ userId }) => userId);
    const questionIds = await battles.chooseQuestions(tx, subject, userIds);
    const id = await battles.create(
      tx,
      {
        subject,
        friend,
        rated,
        questionIds,
        createdAt: now,
        startsAt: new Date(now.getTime() + COUNTDOWN),
      },
      await Promise.all(players.map(async (player) => ({ ...player, mmr: await battles.mmr(player.userId, tx) }))),
    );
    for (const userId of userIds) {
      await stopWaiting(tx, userId, userIds);
      // They are playing now, so what they missed from each other is made up for.
      for (const other of userIds) if (friend && other !== userId) await notifications.remove(tx, userId, other, "challenge_missed");
    }
    if ((await battles.questionCount(subject, tx)) < ENOUGH_QUESTIONS) {
      const { recent, waiting } = await battles.requests(tx, subject, new Date(now.getTime() - DAY));
      if (!waiting && recent < QUESTION_REQUESTS_A_DAY) await battles.requestQuestions(tx, subject);
    }
    return id;
  }

  /** A battle between friends. Only the first few of a day count for MMR. */
  async function startFriendly(tx: Transaction, host: Waiting, guest: { userId: string; timeZone: string }, now: Date): Promise<string> {
    const played = await battles.ratedBetween(tx, guest.userId, host.userId, new Date(now.getTime() - DAY));
    return start(tx, { subject: host.subject, friend: true, rated: played < RATED_FRIEND_BATTLES }, [host, guest], now);
  }

  /** What one player may know. Nothing about how a question went while either of them can still answer it. */
  async function view(situation: Situation, userId: string, questions: Map<string, Question>, now: Date): Promise<Battle> {
    const { battle, players } = situation;
    const me = players.find((player) => player.userId === userId);
    if (!me) throw notFound();
    const over = roundsOver(situation);
    const isOpen = !battle.finishedAt && situation.answers.some(({ position }) => position === over);
    const shown = {
      ...situation,
      answers: situation.answers.filter(({ position, closedAt }) => closedAt && (battle.finishedAt || position < over)),
    };
    const current = (player: Player) => answersOf(situation, player).find(({ position }) => isOpen && position === over);
    const show = async (player: Player): Promise<BattlePlayer> => {
      const [look, own] = await Promise.all([shop.look(player.userId), pictures.list(player.userId)]);
      return {
        name: player.name,
        look,
        pictures: own,
        mmr: player.mmrBefore,
        points: pointsOf(shown, player),
        marks: answersOf(shown, player).map(({ correct }) => correct),
        answered: Boolean(current(player)?.closedAt),
      };
    };
    const rival = players.find((player) => player !== me);
    const open = current(me);
    const canRematch = battle.finishedAt && rival && (await friends.relation(userId, rival.userId)) === "friends";
    const question = open && questions.get(open.questionId);
    return {
      id: battle.id,
      subject: battle.subject,
      friend: battle.friend,
      rated: battle.rated,
      now: now.toISOString(),
      nextAt: battle.finishedAt || isOpen ? null : new Date(opensAt(situation, over)).toISOString(),
      me: await show(me),
      opponent: rival ? await show(rival) : null,
      question:
        open && question
          ? {
              position: open.position,
              prompt: question.prompt,
              options: question.options,
              closesAt: new Date(closesAt(open)).toISOString(),
              response: open.response,
            }
          : null,
      answers: answersOf(shown, me).flatMap(({ questionId, response, correct, points }) => {
        const asked = questions.get(questionId);
        if (!asked) return [];
        const { prompt, options, answer, explanation } = asked;
        return [{ prompt, options, response, correctAnswer: answer, correct, explanation, points }];
      }),
      result: me.outcome && { outcome: me.outcome, mmrChange: me.mmrChange, cutShort: battle.cutShort },
      rematch: canRematch ? await people.username(rival.userId) : null,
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
    against: battles.against,

    async overview(userId: string, now = new Date()): Promise<BattleOverview> {
      const activeId = await db.transaction((tx) => active(tx, userId, now));
      const [record, recent] = await Promise.all([battles.record(userId), battles.recent(userId)]);
      return { record, activeId, recent };
    },

    /** Looks for an opponent, or waits for a friend. Asked again and again until there is a battle. */
    async search(userId: string, { subject, friend, challenge, timeZone }: SearchBattle, now = new Date()): Promise<BattleSearch> {
      const challengedId = friend && challenge ? await friends.friend(userId, challenge) : null;
      return matching(async (tx) => {
        const battleId = await active(tx, userId, now);
        if (battleId) return { battleId, code: null, declined: false };
        const before = await battles.waiting(tx, userId);
        const isSame = before?.subject === subject && (before.code !== null) === friend && before.challengedId === challengedId;
        const same = isSame ? before : null;
        if (before && before.challengedId !== challengedId) await tellMissed(tx, before);
        if (challengedId && !same) await notifications.remove(tx, challengedId, userId, "challenge_missed");
        // Both asked each other for the same battle, such as a rematch, so neither has to accept.
        const other = challengedId && (await battles.waiting(tx, challengedId));
        if (other && !other.declined && other.challengedId === userId && other.subject === subject && now.getTime() - other.seenAt.getTime() < SEARCH_ALIVE) {
          return { battleId: await startFriendly(tx, other, { userId, timeZone }, now), code: null, declined: false };
        }
        const me = {
          userId,
          subject,
          timeZone,
          code: friend ? (same?.code ?? newCode()) : null,
          challengedId,
          declined: same?.declined ?? false,
          // Waiting only counts while they were there.
          joinedAt: same && now.getTime() - same.seenAt.getTime() < SEARCH_ALIVE ? same.joinedAt : now,
          seenAt: now,
        };
        await battles.wait(tx, me);
        if (friend) return { battleId: null, code: me.code, declined: me.declined };

        const mmr = await battles.mmr(userId, tx);
        const apart = await friends.apart(userId, tx);
        const reachable = (await battles.opponents(tx, userId, subject, new Date(now.getTime() - SEARCH_ALIVE)))
          .filter((other) => !apart.has(other.userId))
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
        if (!opponent) return { battleId: null, code: null, declined: false };
        return { battleId: await start(tx, { subject, friend: false, rated: true }, [me, opponent], now), code: null, declined: false };
      });
    },

    /** Friends who are on their battle page, waiting for this student. */
    async challenges(userId: string, now = new Date()): Promise<Challenge[]> {
      const seenSince = (alive: number) => (row: { seenAt: Date }) => now.getTime() - row.seenAt.getTime() < alive;
      const all = await battles.challenges(userId);
      // Someone who closed the browser never said they stopped waiting. Nobody else would notice.
      const over = all.filter((row) => !seenSince(CODE_ALIVE)(row));
      if (over.length > 0) {
        await matching(async (tx) => {
          for (const { personId } of over) {
            const waiting = await battles.waiting(tx, personId);
            if (waiting?.challengedId === userId && !seenSince(CODE_ALIVE)(waiting)) await stopWaiting(tx, personId);
          }
        });
      }
      const rows = await people.withPeople(all.filter(seenSince(SEARCH_ALIVE)));
      return rows.flatMap(({ code, subject, person }) => (code ? [{ code, subject, from: person }] : []));
    },

    decline: (userId: string, code: string) => battles.decline(userId, code),

    /** Returns the battle if someone was found just before. */
    leave: (userId: string, now = new Date()): Promise<string | null> =>
      matching(async (tx) => {
        await stopWaiting(tx, userId);
        return active(tx, userId, now);
      }),

    join: (userId: string, { code, timeZone }: JoinBattle, now = new Date()): Promise<string> =>
      matching(async (tx) => {
        if (await active(tx, userId, now)) throw new AppError("conflict", "Finish the battle you are in first.");
        const host = await battles.byCode(tx, code, new Date(now.getTime() - CODE_ALIVE));
        // A code for one friend says no more to anyone else than a wrong one.
        if (!host || (host.challengedId && host.challengedId !== userId)) throw notFound("That code isn't open. Ask your friend to keep the battle page open, and check the code.");
        if (host.userId === userId) throw new AppError("bad_request", "This is your own code. Send it to a friend.");
        return startFriendly(tx, host, { userId, timeZone }, now);
      }),

    find: (userId: string, id: string, now = new Date()) => act(userId, id, now),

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
