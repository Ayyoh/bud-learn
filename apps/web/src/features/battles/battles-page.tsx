import {
  BATTLE_CODE_LENGTH,
  BATTLE_QUESTIONS,
  type BattleOverview,
  type BattleSubject,
  battleSubjects,
  joinBattleSchema,
  MAX_MMR_CHANGE,
  QUESTION_SECONDS,
  RANK_SIZE,
  RATED_FRIEND_BATTLES,
  rankOf,
  ranks,
} from "@budlearn/contracts";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Swords, UserRound } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Choices } from "@/components/choices";
import { EmptyNote } from "@/components/empty-note";
import { LoadError, Loading } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RankEmblem } from "@/features/look";
import { PageBud } from "@/features/rewards";
import { api } from "@/lib/api";
import { formatMoment, timeZone } from "@/lib/days";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { outcomeNames, signed, subjectIcons, subjectName } from "./labels";
import { battlesQuery } from "./queries";
import { RankCard } from "./rank-card";
import { Search } from "./search";

/** `code` is from a link a friend sent. */
export function BattlesPage({ code }: { code: string | undefined }) {
  // What happened in a battle since the last visit has to show.
  const battles = useQuery({ ...battlesQuery, refetchOnMount: "always" });
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">
        Battles
        <PageBud holding="trophy" />
      </h1>
      <p className="mt-2 text-muted-foreground">
        Answer the same {BATTLE_QUESTIONS} questions as another student. Being right matters most, and being fast helps.
      </p>
      {battles.data ? (
        <Overview overview={battles.data} code={code} />
      ) : battles.isError ? (
        <LoadError message="Couldn't load your battles." onRetry={() => void battles.refetch()} />
      ) : (
        <Loading label="Loading battles…" />
      )}
    </>
  );
}

function Overview({ overview: { record, activeId, recent }, code }: { overview: BattleOverview; code: string | undefined }) {
  const current = rankOf(record.mmr);
  return (
    <>
      <div className="mt-8">
        <RankCard record={record} />
      </div>

      {activeId ? (
        <section className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-foreground bg-card p-5">
          <p className="font-medium">Your battle is still going on.</p>
          <Button asChild>
            <Link to="/battles/$id" params={{ id: activeId }}>
              Go back to it
            </Link>
          </Button>
        </section>
      ) : (
        <Start code={code} />
      )}

      <section className="mt-12">
        <h2 className="mb-3 font-medium">Recent battles</h2>
        {recent.length === 0 ? (
          <EmptyNote>No battles yet</EmptyNote>
        ) : (
          <ul className="divide-y rounded-xl border bg-card">
            {recent.map(({ id, subject, friend, rated, outcome, points, mmrChange, opponent, finishedAt }) => {
              const Icon = subjectIcons[subject];
              return (
                <li key={id}>
                  <Link to="/battles/$id" params={{ id }} className="flex items-center gap-3 px-4 py-3 hover:bg-accent">
                    <Icon aria-hidden className="size-5 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {outcomeNames[outcome]} against {opponent?.name ?? "a deleted account"}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {subjectName(subject)} · {points} to {opponent?.points ?? 0}
                        {friend && " · Friend"} · {formatMoment(finishedAt)}
                      </span>
                    </span>
                    <span className={cn("text-sm font-semibold tabular-nums", (!rated || mmrChange === 0) && "text-muted-foreground")}>
                      {rated ? (
                        <>
                          {signed(mmrChange)} <span className="sr-only">MMR</span>
                        </>
                      ) : (
                        "For fun"
                      )}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="mt-12">
        <h2 className="font-medium">Ranks</h2>
        <p className="mt-1 mb-3 text-sm text-muted-foreground">A new one every {RANK_SIZE} MMR. After the last, MMR keeps going up without a limit.</p>
        <ol className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {ranks.map(({ key, name }, index) => (
            <li
              key={key}
              aria-current={index === current.index ? "true" : undefined}
              className={cn("flex flex-col items-center rounded-xl border bg-card p-3 text-center", index === current.index && "border-foreground")}
            >
              <RankEmblem mmr={index * RANK_SIZE} className={cn("size-16", index > current.index && "opacity-45 grayscale-60")} />
              <p className="mt-2 text-sm font-medium">{name}</p>
              <p className="text-xs text-muted-foreground tabular-nums">
                {index * RANK_SIZE}
                {index === ranks.length - 1 ? "+" : `–${(index + 1) * RANK_SIZE - 1}`}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-12">
        <h2 className="mb-3 font-medium">How it works</h2>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground marker:text-foreground">
          <li>Winning brings 1 to {MAX_MMR_CHANGE} MMR and losing costs as much. Beating a stronger player is worth more.</li>
          <li>MMR never goes below zero, and only battles change it.</li>
          <li>You have {QUESTION_SECONDS} seconds for each question. Take your time to read the explanation after it.</li>
          <li>
            Against the same friend, {RATED_FRIEND_BATTLES} battles in 24 hours count for MMR. After that you can keep playing for fun.
          </li>
          <li>Giving up or leaving counts as a loss.</li>
          <li>Right answers bring XP too, whether you win or lose.</li>
        </ul>
      </section>
    </>
  );
}

function Start({ code }: { code: string | undefined }) {
  const navigate = useNavigate();
  const [subject, setSubject] = useState<BattleSubject>("math");
  const [searching, setSearching] = useState<{ friend: boolean } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const join = useMutation({
    mutationFn: api.joinBattle,
    onSuccess: ({ battleId }) => battleId && navigate({ to: "/battles/$id", params: { id: battleId } }),
  });

  if (searching) {
    return <Search search={{ subject, friend: searching.friend, timeZone: timeZone() }} onStop={() => setSearching(null)} />;
  }

  function handleJoin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = joinBattleSchema.safeParse({ code: new FormData(event.currentTarget).get("code"), timeZone: timeZone() });
    setProblem(parsed.success ? null : (parsed.error.issues[0]?.message ?? "Check the code."));
    if (parsed.success) join.mutate(parsed.data);
  }
  const error = problem ?? (join.isError && errorMessage(join.error, "Couldn't join. Check your connection and try again."));

  return (
    <section aria-label="Start a battle" className="mt-3 rounded-xl border bg-card p-5">
      <Choices
        legend="Subject"
        name="subject"
        options={battleSubjects.map(({ key, name }) => {
          const Icon = subjectIcons[key];
          return {
            value: key,
            label: (
              <span className="flex items-center gap-2">
                <Icon aria-hidden className="size-4" />
                {name}
              </span>
            ),
          };
        })}
        selected={[subject]}
        onChange={([next]) => next && setSubject(next)}
      />
      <div className="mt-5 flex flex-wrap gap-2">
        <Button onClick={() => setSearching({ friend: false })}>
          <Swords aria-hidden />
          Find an opponent
        </Button>
        <Button variant="outline" onClick={() => setSearching({ friend: true })}>
          <UserRound aria-hidden />
          Battle a friend
        </Button>
      </div>
      <form onSubmit={handleJoin} noValidate className="mt-5 border-t pt-5">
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
    </section>
  );
}
