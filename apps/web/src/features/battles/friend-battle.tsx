import { BATTLE_CODE_LENGTH, type BattleSubject, joinBattleSchema } from "@budlearn/contracts";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Check, Copy } from "lucide-react";
import { type FormEvent, useState } from "react";
import { FixedWindow } from "@/components/fixed-window";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { timeZone } from "@/lib/days";
import { errorMessage } from "@/lib/errors";
import { subjectName } from "./labels";
import { useSearch } from "./search";
import { SubjectChoices } from "./subject-choices";

interface FriendBattleProps {
  open: boolean;
  onClose: () => void;
  /** From a link a friend sent. */
  code: string | undefined;
}

/** The window for battling someone the student knows: get a code to send, or use theirs. Closing it takes the code back. */
export function FriendBattle({ open, onClose, code }: FriendBattleProps) {
  return (
    <FixedWindow title="Battle a friend" open={open} onClose={onClose}>
      <FriendForm code={code} />
    </FixedWindow>
  );
}

function FriendForm({ code }: { code: string | undefined }) {
  const [subject, setSubject] = useState<BattleSubject>("math");
  const [isWaiting, setWaiting] = useState(false);
  if (isWaiting) return <Waiting subject={subject} onStop={() => setWaiting(false)} />;
  return (
    <>
      <SubjectChoices name="friend-subject" subject={subject} onChange={setSubject} />
      <Button className="mt-4" onClick={() => setWaiting(true)}>
        Get a code
      </Button>
      <JoinForm code={code} />
    </>
  );
}

function JoinForm({ code }: { code: string | undefined }) {
  const navigate = useNavigate();
  const [problem, setProblem] = useState<string | null>(null);
  const join = useMutation({
    mutationFn: api.joinBattle,
    onSuccess: ({ battleId }) => battleId && navigate({ to: "/battles/$id", params: { id: battleId } }),
  });

  function handleJoin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = joinBattleSchema.safeParse({ code: new FormData(event.currentTarget).get("code"), timeZone: timeZone() });
    setProblem(parsed.success ? null : (parsed.error.issues[0]?.message ?? "Check the code."));
    if (parsed.success) join.mutate(parsed.data);
  }
  const error = problem ?? (join.isError && errorMessage(join.error, "Couldn't join. Check your connection and try again."));

  return (
    <form onSubmit={handleJoin} noValidate className="mt-6 border-t pt-5">
      <Label htmlFor="battle-code">Got a code from a friend?</Label>
      <div className="mt-2 flex max-w-xs gap-2">
        <Input
          id="battle-code"
          name="code"
          defaultValue={code}
          maxLength={BATTLE_CODE_LENGTH + 2}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="ABC234"
          aria-invalid={Boolean(error)}
          aria-describedby="battle-code-error"
          className="font-mono tracking-widest uppercase placeholder:text-muted-foreground/60"
        />
        <Button type="submit" variant="outline" disabled={join.isPending}>
          {join.isPending ? "Joining…" : "Join"}
        </Button>
      </div>
      <p id="battle-code-error" role="alert" className="mt-2 text-sm text-destructive empty:hidden">
        {error}
      </p>
    </form>
  );
}

function Waiting({ subject, onStop }: { subject: BattleSubject; onStop: () => void }) {
  const { code, time, isOffline, stop, isStopping } = useSearch({ subject, friend: true, timeZone: timeZone() }, onStop);
  return (
    <div className="py-4 text-center">
      <p role="status" className="font-medium">
        Waiting for your friend…
      </p>
      <p className="mt-1 text-sm text-muted-foreground tabular-nums">
        {subjectName(subject)} · {time}
      </p>
      {code && <Code code={code} />}
      {isOffline && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          Couldn't reach BudLearn. Trying again…
        </p>
      )}
      <Button variant="outline" className="mt-6" disabled={isStopping} onClick={stop}>
        Cancel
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
