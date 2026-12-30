import type { SearchBattle } from "@budlearn/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Check, Copy } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { subjectName } from "./labels";
import { searchQuery } from "./queries";

/** Waits for an opponent, or for a friend to use the code, and then opens the battle. */
export function Search({ search, onStop }: { search: SearchBattle; onStop: () => void }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const query = searchQuery(search);
  const { data, isError } = useQuery(query);
  const seconds = useSeconds();
  const battleId = data?.battleId;
  const open = (id: string) => void navigate({ to: "/battles/$id", params: { id } });
  const openFound = useEffectEvent(open);
  useEffect(() => {
    if (battleId) openFound(battleId);
  }, [battleId]);
  // Leaving the page any other way also ends the search, or someone would be matched with nobody.
  // React mounts twice in development, and leaving in between would take back the code that was just given out.
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    clearTimeout(leaving.current);
    return () => {
      leaving.current = setTimeout(() => void api.leaveBattleSearch().catch(() => {}));
    };
  }, []);

  const stop = useMutation({
    mutationFn: async () => {
      await queryClient.cancelQueries({ queryKey: query.queryKey });
      return api.leaveBattleSearch();
    },
    // An opponent may have been found just before.
    onSuccess: ({ battleId: found }) => (found ? open(found) : onStop()),
    onError: onStop,
  });

  return (
    <section aria-label="Looking for an opponent" className="mt-3 rounded-xl border bg-card p-8 text-center">
      <span aria-hidden className="mx-auto mb-4 block size-10 animate-spin rounded-full border-3 border-muted border-t-foreground" />
      <p role="status" className="font-medium">
        {search.friend ? "Waiting for your friend…" : "Looking for an opponent…"}
      </p>
      <p className="mt-1 text-sm text-muted-foreground tabular-nums">
        {subjectName(search.subject)} · {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
      </p>
      {search.friend && data?.code && <Code code={data.code} />}
      {!search.friend && seconds >= 45 && (
        <p className="mt-3 text-sm text-muted-foreground">Nobody else is looking right now. You can keep waiting, or battle a friend with a code.</p>
      )}
      {isError && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          Couldn't reach BudLearn. Trying again…
        </p>
      )}
      <Button variant="outline" className="mt-6" disabled={stop.isPending} onClick={() => stop.mutate()}>
        Cancel
      </Button>
    </section>
  );
}

function Code({ code }: { code: string }) {
  const link = `${window.location.origin}/battles?code=${code}`;
  const copy = useMutation({ mutationFn: () => navigator.clipboard.writeText(link) });
  return (
    <div className="mt-5">
      <p className="text-sm text-muted-foreground">Send your friend this code, or the link. Keep this page open.</p>
      <p aria-label={`Code ${[...code].join(" ")}`} className="mt-2 font-mono text-3xl font-semibold tracking-[0.25em]">
        {code}
      </p>
      <Button variant="outline" size="sm" className="mt-3" onClick={() => copy.mutate()}>
        {copy.isSuccess ? <Check aria-hidden /> : <Copy aria-hidden />}
        {copy.isSuccess ? "Copied" : "Copy link"}
      </Button>
      {copy.isError && <p className="mt-2 text-sm text-muted-foreground wrap-anywhere">{link}</p>}
    </div>
  );
}

function useSeconds() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const startedAt = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);
  return seconds;
}
