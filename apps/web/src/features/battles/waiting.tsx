import type { BattleSubject, Person } from "@budlearn/contracts";
import { useMutation } from "@tanstack/react-query";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { timeZone } from "@/lib/days";
import { subjectName } from "./labels";
import { useSearch } from "./search";

interface WaitingProps {
  subject: BattleSubject;
  /** Who was challenged. Null when anyone with the code can join. */
  friend: Pick<Person, "username" | "name"> | null;
  onStop: () => void;
}

/** Challenges a friend, or gives out a code, for as long as it is on the page. */
export function Waiting({ subject, friend, onStop }: WaitingProps) {
  const { code, time, isOffline, isDeclined, stop, isStopping } = useSearch(
    { subject, friend: true, timeZone: timeZone(), ...(friend && { challenge: friend.username }) },
    onStop,
  );
  return (
    <div className="py-4 text-center">
      <p role="status" className="font-medium">
        {isDeclined ? `${friend?.name} can't battle right now` : `Waiting for ${friend?.name ?? "your friend"}…`}
      </p>
      {!isDeclined && (
        <p className="mt-1 text-sm text-muted-foreground tabular-nums">
          {subjectName(subject)} · {time}
        </p>
      )}
      {friend
        ? !isDeclined && <p className="mt-4 text-sm text-muted-foreground">They see your challenge if they have BudLearn open. Keep this window open.</p>
        : code && <Code code={code} />}
      {isOffline && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          Couldn't reach BudLearn. Trying again…
        </p>
      )}
      <Button variant="outline" className="mt-6" disabled={isStopping} onClick={stop}>
        {isDeclined ? "Back" : "Cancel"}
      </Button>
    </div>
  );
}

function Code({ code }: { code: string }) {
  const link = `${window.location.origin}/battles?code=${code}`;
  const copy = useMutation({ mutationFn: () => navigator.clipboard.writeText(link) });
  return (
    <div className="mt-5">
      <p className="text-sm text-muted-foreground">Send your friend this code, or the link. Keep this window open.</p>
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
