import { BATTLE_CODE_LENGTH, type BattleSubject, joinBattleSchema, type Person } from "@budlearn/contracts";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { FixedWindow } from "@/components/fixed-window";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { liveFriendsQuery, PersonRow } from "@/features/friends";
import { api } from "@/lib/api";
import { timeZone } from "@/lib/days";
import { errorMessage } from "@/lib/errors";
import { SubjectChoices } from "./subject-choices";
import { Waiting } from "./waiting";

interface FriendBattleProps {
  open: boolean;
  onClose: () => void;
  /** From a link a friend sent. */
  code: string | undefined;
}

/**
 * The window for battling someone the student knows: challenge a friend, get a code to send, or use theirs. Closing it
 * takes the challenge or code back.
 */
export function FriendBattle({ open, onClose, code }: FriendBattleProps) {
  return (
    <FixedWindow title="Battle a friend" open={open} onClose={onClose}>
      <FriendForm code={code} />
    </FixedWindow>
  );
}

function FriendForm({ code }: { code: string | undefined }) {
  const [subject, setSubject] = useState<BattleSubject>("math");
  /** Who the student waits for: a friend, or anyone with the code. */
  const [waitingFor, setWaitingFor] = useState<Person | "code" | null>(null);
  const { data } = useQuery(liveFriendsQuery);
  const friends = data?.friends ?? [];
  if (waitingFor) {
    return <Waiting subject={subject} friend={waitingFor === "code" ? null : waitingFor} onStop={() => setWaitingFor(null)} />;
  }
  return (
    <>
      <SubjectChoices name="friend-subject" subject={subject} onChange={setSubject} />
      {friends.length > 0 && (
        <>
          <h3 className="mt-5 mb-2 text-sm font-medium">Your friends</h3>
          <ul className="max-h-60 divide-y overflow-y-auto rounded-xl border">
            {friends.map((person) => (
              <PersonRow key={person.username} person={person} online={person.online}>
                <Button
                  size="sm"
                  variant="outline"
                  aria-label={`Challenge ${person.name}`}
                  onClick={() => setWaitingFor(person)}
                >
                  Challenge
                </Button>
              </PersonRow>
            ))}
          </ul>
          <h3 className="mt-5 text-sm font-medium">Someone else?</h3>
        </>
      )}
      <Button variant={friends.length > 0 ? "outline" : "default"} className={friends.length > 0 ? "mt-2" : "mt-4"} onClick={() => setWaitingFor("code")}>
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
