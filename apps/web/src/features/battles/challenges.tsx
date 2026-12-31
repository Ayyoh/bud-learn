import type { Challenge } from "@budlearn/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/features/look";
import { api } from "@/lib/api";
import { timeZone } from "@/lib/days";
import { errorMessage } from "@/lib/errors";
import { subjectName } from "./labels";
import { battleQuery, challengesQuery } from "./queries";

/** Shows on any page when a friend wants to battle, for as long as they wait. Not during a battle, but after it, for a rematch. */
export function Challenges() {
  const battleId = useLocation({ select: ({ pathname }) => /^\/battles\/(.+)$/.exec(pathname)?.[1] });
  // Only looks at what the battle's own page has loaded.
  const { data: battle } = useQuery({ ...battleQuery(battleId ?? ""), enabled: false });
  const inBattle = battleId !== undefined && !battle?.result;
  const { data: challenges = [] } = useQuery({ ...challengesQuery, enabled: !inBattle });
  const [challenge] = challenges;
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-4 z-45 flex justify-center px-4">
      {challenge && !inBattle && <Invitation key={challenge.code} challenge={challenge} />}
    </div>
  );
}

function Invitation({ challenge: { code, subject, from } }: { challenge: Challenge }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { queryKey } = challengesQuery;
  const accept = useMutation({
    mutationFn: () => api.joinBattle({ code, timeZone: timeZone() }),
    onSuccess: ({ battleId }) => battleId && navigate({ to: "/battles/$id", params: { id: battleId } }),
  });
  const decline = useMutation({
    mutationFn: () => api.declineChallenge(code),
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });
  const isBusy = accept.isPending || accept.isSuccess || decline.isPending;
  return (
    <div className="pointer-events-auto flex w-full max-w-md animate-in flex-wrap items-center gap-3 rounded-xl border border-foreground bg-card p-4 shadow-2xl fade-in slide-in-from-bottom-4">
      <Avatar name={from.name} border={from.border} picture={from.avatar} className="size-10 text-sm" />
      <p className="min-w-32 flex-1 text-sm">
        <span className="font-medium wrap-anywhere">{from.name}</span> wants to battle
        <span className="block text-xs text-muted-foreground">{subjectName(subject)}</span>
      </p>
      <div className="flex gap-2">
        <Button size="sm" disabled={isBusy} onClick={() => accept.mutate()}>
          Accept
        </Button>
        <Button size="sm" variant="outline" disabled={isBusy} onClick={() => decline.mutate()}>
          Not now
        </Button>
      </div>
      {accept.isError && <p className="basis-full text-sm text-destructive">{errorMessage(accept.error, "Couldn't join. Try again.")}</p>}
    </div>
  );
}
