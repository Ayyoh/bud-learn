import type { AnswerBattle, Battle } from "@budlearn/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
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
import { useCollectRewards } from "@/features/rewards";
import { api } from "@/lib/api";
import { isNotFound } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { FaceOff, Fighter, EmptyFighter } from "./fighter";
import { subjectName } from "./labels";
import { battleQuery, battlesQuery, serverNow } from "./queries";
import { Result } from "./result";
import { Question, Reveal } from "./round";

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
  const answer = useMutation({ mutationFn: (given: AnswerBattle) => change(() => api.answerBattle(id, given)) });
  const giveUp = useMutation({ mutationFn: () => change(() => api.giveUpBattle(id)) });

  const untilNext = battle.nextAt ? Math.max(1, Math.ceil((Date.parse(battle.nextAt) - now) / 1000)) : 0;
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
  // Until the first question, there is time to look at each other.
  const isMeeting = !result && !question && !last;
  const other = opponent?.name ?? "your opponent";
  return (
    <>
      <h1 className="sr-only">
        {subjectName(subject)} battle against {opponent?.name ?? "a deleted account"}
      </h1>
      <p className="mb-4 text-center text-sm text-muted-foreground">
        {subjectName(subject)} · {friend ? "Friend battle" : "Matchmaking"} · {rated ? "Counts for MMR" : "For fun, no MMR"}
      </p>
      <FaceOff
        me={
          <Fighter
            player={me}
            isMe
            compact={!isMeeting}
            score={isMeeting ? undefined : me}
            className={cn(isMeeting && "duration-500 motion-safe:animate-in motion-safe:slide-in-from-left-16")}
          />
        }
        opponent={
          opponent ? (
            <Fighter
              player={opponent}
              compact={!isMeeting}
              score={isMeeting ? undefined : opponent}
              className={cn(isMeeting && "duration-500 motion-safe:animate-in motion-safe:slide-in-from-right-16")}
            />
          ) : (
            <EmptyFighter label="Deleted account" compact />
          )
        }
      />

      <div className="mt-6">
        {result ? (
          <Result battle={battle} result={result} />
        ) : question ? (
          <Question
            key={question.position}
            question={question}
            now={now}
            sending={answer.isPending ? answer.variables.response : null}
            opponent={other}
            onAnswer={(response) => answer.mutate({ position: question.position, response })}
          />
        ) : last ? (
          <Reveal answer={last} number={answers.length} seconds={untilNext} />
        ) : (
          <div role="status" className="py-6 text-center">
            <p className="text-muted-foreground">Get ready</p>
            <p key={untilNext} className="mt-2 animate-in text-6xl font-semibold tabular-nums duration-300 zoom-in-50">
              {untilNext}
            </p>
          </div>
        )}
      </div>

      {(offline || answer.isError || giveUp.isError) && !result && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          Couldn't reach BudLearn. Check your connection.
        </p>
      )}

      {!result && (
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
