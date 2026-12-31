import { COINS, GROUP_GOAL_MIN_XP, type GoalWeek, groupGoals } from "@budlearn/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Coins, Target } from "lucide-react";
import type { ReactNode } from "react";
import { NativeSelect } from "@/components/native-select";
import { LoadError, Loading } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { Meter, useCollectRewards } from "@/features/rewards";
import { api } from "@/lib/api";
import { timeZone } from "@/lib/days";
import { errorMessage } from "@/lib/errors";
import { groupGoalQuery } from "./queries";

const xp = (amount: number) => `${amount.toLocaleString()} XP`;

/** The XP a group aims for together each week, and the coins for everyone who helped. */
export function GroupGoal({ id, isOwner }: { id: string; isOwner: boolean }) {
  const queryClient = useQueryClient();
  const collectRewards = useCollectRewards();
  const { data: goal, isError, refetch } = useQuery({ ...groupGoalQuery(id), refetchOnMount: "always" });
  const onSettled = () => queryClient.invalidateQueries({ queryKey: ["group-goals"] });
  const change = useMutation({
    mutationFn: (target: (typeof groupGoals)[number] | null) => api.setGroupGoal(id, { target, timeZone: timeZone() }),
    onSettled,
  });
  const collect = useMutation({
    mutationFn: (week: string) => api.collectGroupGoal(id, week, timeZone()),
    onSuccess: () => void collectRewards({ quiet: true }),
    onSettled,
  });
  const failed = [change, collect].find((mutation) => mutation.isError);
  const collectButton = ({ week }: GoalWeek, label: string) => (
    <Button size="sm" disabled={collect.isPending} onClick={() => collect.mutate(week)}>
      <Coins aria-hidden />
      {label}
    </Button>
  );
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-medium">Weekly goal</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Reach it together, and everyone who added {xp(GROUP_GOAL_MIN_XP)} or more gets {COINS.groupGoal} coins.
          </p>
        </div>
        {goal && isOwner && (
          <NativeSelect
            aria-label="Goal of the group"
            value={goal.thisWeek?.target ?? ""}
            disabled={change.isPending}
            onChange={({ target: { value } }) => change.mutate(groupGoals.find((target) => String(target) === value) ?? null)}
          >
            <option value="">No goal</option>
            {groupGoals.map((target) => (
              <option key={target} value={target}>
                {xp(target)}
              </option>
            ))}
          </NativeSelect>
        )}
      </div>
      {!goal ? (
        isError ? (
          <LoadError message="Couldn't load the goal." onRetry={() => void refetch()} />
        ) : (
          <Loading label="Loading goal…" />
        )
      ) : (
        <div className="space-y-3">
          {goal.lastWeek && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-sm">
              You reached last week's goal of {xp(goal.lastWeek.target)} together.
              {collectButton(goal.lastWeek, `Collect ${COINS.groupGoal} coins`)}
            </div>
          )}
          {goal.thisWeek ? (
            <Week week={goal.thisWeek}>{goal.thisWeek.canCollect && collectButton(goal.thisWeek, `Collect ${COINS.groupGoal} coins`)}</Week>
          ) : (
            <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
              {isOwner ? "Choose how much XP to earn together each week." : "This group has no goal. Whoever looks after it can choose one."}
            </p>
          )}
        </div>
      )}
      {failed && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {errorMessage(failed.error, "That didn't work. Try again.")}
        </p>
      )}
    </section>
  );
}

function Week({ week: { target, xp: earned, mine, collected, canCollect }, children }: { week: GoalWeek; children: ReactNode }) {
  return (
    <div className="rounded-xl border p-4">
      <p className="mb-2 flex items-baseline justify-between gap-3 text-sm tabular-nums">
        <span className="font-medium">
          {earned.toLocaleString()} of {xp(target)}
        </span>
        <span className="text-muted-foreground">{earned >= target ? "Reached!" : `${xp(target - earned)} to go`}</span>
      </p>
      <Meter value={earned} max={target} />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
        <p>
          {mine === null
            ? "You hide your XP or activity from friends, so yours isn't counted here."
            : `You added ${xp(mine)}.${collected ? " You have your coins for this week." : !canCollect && earned >= target ? ` Add ${xp(GROUP_GOAL_MIN_XP - mine)} more to get coins too.` : ""}`}
        </p>
        {children}
      </div>
    </div>
  );
}

/** The goal in one line, for above the chat. Nothing while the group has none. */
export function GroupGoalBar({ id, onOpen }: { id: string; onOpen?: (() => void) | undefined }) {
  const { data } = useQuery(groupGoalQuery(id));
  const week = data?.lastWeek ?? data?.thisWeek;
  if (!week) return null;
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onOpen}
      className="flex w-full shrink-0 items-center gap-3 border-b px-4 py-2 text-left text-xs text-muted-foreground tabular-nums outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
    >
      <Target aria-hidden className="size-4 shrink-0" />
      <span className="sr-only">Weekly goal: </span>
      <span className="min-w-0 flex-1">
        <Meter value={week.xp} max={week.target} />
      </span>
      <span className={week.canCollect ? "font-medium text-foreground" : undefined}>
        {week.canCollect ? `${COINS.groupGoal} coins to collect` : `${week.xp.toLocaleString()} / ${xp(week.target)}`}
      </span>
    </button>
  );
}
