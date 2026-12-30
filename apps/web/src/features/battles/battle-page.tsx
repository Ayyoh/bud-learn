import { type AnswerBattle, type Battle, BATTLE_QUESTIONS, type BattlePlayer, QUESTION_SECONDS, rankOf } from "@budlearn/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Check, X } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { LoadError, Loading } from "@/components/query-state";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Unavailable } from "@/components/unavailable";
import { Avatar, RankEmblem } from "@/features/look";
import { useCollectRewards } from "@/features/rewards";
import { api } from "@/lib/api";
import { isNotFound } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { subjectName } from "./labels";
import { battleQuery, battlesQuery, serverNow } from "./queries";
import { Answers, Result } from "./result";

export function BattlePage({ id }: { id: string }) {
  const query = useQuery(battleQuery(id));
  if (query.data) return <Arena key={id} battle={query.data} receivedAt={query.dataUpdatedAt} offline={query.isRefetchError} />;
  if (isNotFound(query.error)) {
    return (
      <Unavailable title="This battle isn't here" reason="Only the two students in it can open it.">
        <Button asChild>
          <Link to="/battles">Go to battles</Link>
        </Button>
      </Unavailable>
    );
  }
  if (query.isError) return <LoadError message="Couldn't load the battle." onRetry={() => void query.refetch()} />;
  return <Loading label="Loading the battle…" />;
}

function Arena({ battle, receivedAt, offline }: { battle: Battle; receivedAt: number; offline: boolean }) {
  const { id, me, opponent, question, answers, result, friend, rated, subject } = battle;
  const queryClient = useQueryClient();
  const collectRewards = useCollectRewards();
  const now = serverNow(battle, receivedAt, useNow(!result));

  /** Sends something, and shows how the battle stands after it. */
  const change = async (send: () => Promise<Battle>) => {
    const { queryKey } = battleQuery(id);
    // An older answer still on its way must not replace the newer one.
    await queryClient.cancelQueries({ queryKey });
    try {
      queryClient.setQueryData(queryKey, await send());
    } finally {
      void queryClient.invalidateQueries({ queryKey });
    }
  };
  const next = useMutation({ mutationFn: () => change(() => api.nextBattleQuestion(id)) });
  const answer = useMutation({ mutationFn: (given: AnswerBattle) => change(() => api.answerBattle(id, given)) });
  const giveUp = useMutation({ mutationFn: () => change(() => api.giveUpBattle(id)) });

  const untilStart = Math.ceil((Date.parse(battle.startsAt) - now) / 1000);
  const waiting = !result && untilStart > 0;
  const showNext = useEffectEvent(() => next.mutate());
  const startNow = !result && !waiting && !question && answers.length === 0;
  useEffect(() => {
    if (startNow) showNext();
  }, [startNow]);

  const played = useRef(!result);
  const celebrate = useEffectEvent(() => {
    void queryClient.invalidateQueries({ queryKey: battlesQuery.queryKey });
    void queryClient.invalidateQueries({ queryKey: ["profile-card"] });
    void collectRewards();
  });
  const over = result !== null;
  useEffect(() => {
    // Not for an old battle opened from the list.
    if (over && played.current) celebrate();
  }, [over]);

  const last = answers.at(-1);
  const isDone = answers.length >= BATTLE_QUESTIONS;
  return (
    <>
      <h1 className="sr-only">
        {subjectName(subject)} battle against {opponent?.name ?? "a deleted account"}
      </h1>
      <p className="mb-3 text-center text-sm text-muted-foreground">
        {subjectName(subject)} · {friend ? "Friend battle" : "Matchmaking"} · {rated ? "Counts for MMR" : "For fun, no MMR"}
      </p>
      <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-2 rounded-xl border bg-card p-4 sm:gap-4 sm:p-5">
        <Player player={me} label="You" />
        <span aria-hidden className="self-center text-sm font-semibold text-muted-foreground">
          VS
        </span>
        {opponent ? <Player player={opponent} label={opponent.name} /> : <p className="self-center text-center text-sm">Deleted account</p>}
      </div>

      <div className="mt-6">
        {result ? (
          <Result battle={battle} result={result} />
        ) : waiting ? (
          <div role="status" className="py-16 text-center">
            <p className="text-muted-foreground">Get ready</p>
            <p key={untilStart} className="mt-2 animate-in text-6xl font-semibold tabular-nums duration-300 zoom-in-50">
              {untilStart}
            </p>
          </div>
        ) : question ? (
          <Question
            key={question.position}
            question={question}
            now={now}
            chosen={answer.isPending ? answer.variables.response : null}
            onAnswer={(response) => answer.mutate({ position: question.position, response })}
          />
        ) : last ? (
          <>
            <p role="status" className="mb-3 font-medium">
              {last.correct ? `Right! +${last.points} points` : last.response === null ? "Time's up" : "Not quite"}
            </p>
            <Answers answers={[last]} />
            {isDone ? (
              <p role="status" className="mt-6 text-center text-muted-foreground">
                You're done. Waiting for {opponent?.name ?? "your opponent"} to finish…
              </p>
            ) : (
              <Button autoFocus className="mt-4 w-full sm:w-auto" disabled={next.isPending} onClick={() => next.mutate()}>
                Next question
              </Button>
            )}
          </>
        ) : (
          <Loading label="Loading the first question…" />
        )}
      </div>

      {(offline || next.isError || answer.isError || giveUp.isError) && !result && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          Couldn't reach BudLearn. Check your connection.{" "}
          {next.isError && (
            <Button variant="outline" size="sm" onClick={() => next.mutate()}>
              Try again
            </Button>
          )}
        </p>
      )}

      {!result && !isDone && (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" size="sm" className="mt-8 text-muted-foreground" disabled={giveUp.isPending}>
              Give up
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Give up this battle?</AlertDialogTitle>
              <AlertDialogDescription>
                It counts as a loss{rated && ", and you lose MMR"}. You keep the XP for what you got right.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep playing</AlertDialogCancel>
              <AlertDialogAction onClick={() => giveUp.mutate()}>Give up</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  );
}

function Player({ player: { name, look, pictures, mmr, points, marks }, label }: { player: BattlePlayer; label: string }) {
  const { rank } = rankOf(mmr);
  const right = marks.filter(Boolean).length;
  return (
    <div className="flex min-w-0 flex-col items-center text-center">
      <span className="relative">
        <Avatar name={name} border={look.border} picture={pictures.avatar} className="size-16 text-lg sm:size-20" />
        <RankEmblem mmr={mmr} className="absolute -right-3 -bottom-2 size-9" />
      </span>
      <p className="mt-3 w-full truncate text-sm font-medium">{label}</p>
      <p className="text-xs text-muted-foreground tabular-nums">
        {rank.name} · {mmr}
      </p>
      <p className="mt-2 text-2xl font-semibold tabular-nums">
        {points} <span className="sr-only">points</span>
      </p>
      <p className="sr-only">
        {right} right of {marks.length} answered
      </p>
      <span aria-hidden className="mt-2 flex gap-1">
        {Array.from({ length: BATTLE_QUESTIONS }, (_, index) => (
          <span
            key={index}
            className={cn(
              "flex size-3.5 items-center justify-center rounded-full bg-muted sm:size-4",
              marks[index] === true && "bg-foreground text-background",
              marks[index] === false && "border border-destructive bg-transparent text-destructive",
            )}
          >
            {marks[index] === true && <Check className="size-2.5" strokeWidth={4} />}
            {marks[index] === false && <X className="size-2.5" strokeWidth={4} />}
          </span>
        ))}
      </span>
    </div>
  );
}

interface QuestionProps {
  question: NonNullable<Battle["question"]>;
  now: number;
  /** The answer being sent. */
  chosen: string | null;
  onAnswer: (response: string) => void;
}

function Question({ question: { position, prompt, options, closesAt }, now, chosen, onAnswer }: QuestionProps) {
  const left = Math.max(0, Date.parse(closesAt) - now) / 1000;
  const heading = useRef<HTMLHeadingElement>(null);
  // Read out right away, and the next Tab reaches the first answer.
  useEffect(() => heading.current?.focus(), []);
  return (
    <section>
      <div className="flex items-center gap-3 text-sm text-muted-foreground tabular-nums">
        <span>
          {position + 1} of {BATTLE_QUESTIONS}
        </span>
        <span aria-hidden className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
          <span
            className={cn("block h-full rounded-full transition-[width] duration-200 ease-linear", left <= 5 ? "bg-destructive" : "bg-foreground")}
            style={{ width: `${Math.min(100, (left / QUESTION_SECONDS) * 100)}%` }}
          />
        </span>
        <span role="timer" className={cn("w-6 text-right font-medium", left <= 5 && "text-destructive")}>
          {Math.ceil(left)}
        </span>
      </div>
      <h2 ref={heading} tabIndex={-1} className="mt-5 text-xl font-semibold outline-none">
        {prompt}
      </h2>
      <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            disabled={chosen !== null || left <= 0}
            onClick={() => onAnswer(option)}
            className={cn(
              "min-h-14 rounded-xl border bg-card px-4 py-3 text-left font-medium transition-colors outline-none hover:border-foreground/40 hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none",
              chosen === option ? "border-foreground bg-accent" : "disabled:opacity-60",
            )}
          >
            {option}
          </button>
        ))}
      </div>
    </section>
  );
}

const TICK_MS = 200;

/** The time on this device, updated while `running`. */
function useNow(running: boolean) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, [running]);
  return now;
}
