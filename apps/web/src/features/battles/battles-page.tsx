import {
  BATTLE_QUESTIONS,
  type BattleOverview,
  type BattleSubject,
  MAX_MMR_CHANGE,
  QUESTION_SECONDS,
  RANK_SIZE,
  RATED_FRIEND_BATTLES,
  rankOf,
  ranks,
} from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { UserRound } from "lucide-react";
import { type ComponentProps, useState } from "react";
import { EmptyNote } from "@/components/empty-note";
import { LoadError, Loading } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { RankEmblem } from "@/features/look";
import { PageBud } from "@/features/rewards";
import { formatMoment } from "@/lib/days";
import { cn } from "@/lib/utils";
import { FriendBattle } from "./friend-battle";
import { outcomeNames, signed, subjectIcons, subjectName } from "./labels";
import { Lobby } from "./lobby";
import { battlesQuery } from "./queries";
import { RankCard } from "./rank-card";
import { SubjectChoices } from "./subject-choices";
import { useMe } from "./use-me";

/** `code` is from a link a friend sent. */
export function BattlesPage({ code }: { code: string | undefined }) {
  // What happened in a battle since the last visit has to show.
  const battles = useQuery({ ...battlesQuery, refetchOnMount: "always" });
  const [isSearching, setSearching] = useState(false);
  const [withFriend, setWithFriend] = useState(code !== undefined);
  // One battle at a time, and one way of finding it.
  const isFree = battles.data !== undefined && battles.data.activeId === null;
  return (
    <div data-wide>
      <div className="flex items-start justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">
          Battles
          <PageBud holding="trophy" />
        </h1>
        <Button variant="outline" disabled={!isFree || isSearching} onClick={() => setWithFriend(true)}>
          <UserRound aria-hidden />
          Battle a friend
        </Button>
      </div>
      <p className="mt-2 text-muted-foreground">
        Answer the same {BATTLE_QUESTIONS} questions at the same time. Being right counts most, then speed.
      </p>
      {battles.data ? (
        <Overview overview={battles.data} isSearching={isSearching} onSearching={setSearching} canSearch={isFree && !withFriend} />
      ) : battles.isError ? (
        <LoadError message="Couldn't load your battles." onRetry={() => void battles.refetch()} />
      ) : (
        <Loading label="Loading battles…" />
      )}
      <FriendBattle open={withFriend && isFree} onClose={() => setWithFriend(false)} code={code} />
    </div>
  );
}

interface OverviewProps extends Pick<ComponentProps<typeof Lobby>, "isSearching" | "onSearching" | "canSearch"> {
  overview: BattleOverview;
}

function Overview({ overview: { record, activeId, recent }, isSearching, ...lobby }: OverviewProps) {
  const me = useMe(record.mmr);
  const current = rankOf(record.mmr);
  const [subject, setSubject] = useState<BattleSubject>("math");
  return (
    // Two columns when there is room. Otherwise they dissolve into one, where the rank comes right after the players.
    <div className="mt-5 flex flex-col wide:grid wide:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] wide:items-start wide:gap-8">
      <div className="max-wide:contents">
        <div className="mb-3 max-wide:-order-2">
          <Lobby me={me} subject={subject} isSearching={isSearching && !activeId} {...lobby} />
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
          <section aria-label="Subject" className="mt-3 rounded-xl border bg-card p-4">
            <SubjectChoices name="subject" subject={subject} onChange={setSubject} disabled={isSearching} />
          </section>
        )}

        <section className="mt-12 wide:mt-8">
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

      </div>
      <div className="max-wide:contents">
        <div className="max-wide:-order-1">
          <RankCard record={record} />
        </div>

        <section className="mt-12 wide:mt-8">
          <h2 className="font-medium">Ranks</h2>
          <p className="mt-1 mb-3 text-sm text-muted-foreground">A new one every {RANK_SIZE} MMR, each with the divisions I, II and III. After Luminary, MMR keeps going up without a limit.</p>
          <ol className="grid grid-cols-2 gap-3 sm:grid-cols-5 wide:gap-2">
            {ranks.map(({ key, name }, index) => (
              <li
                key={key}
                aria-current={index === current.index ? "true" : undefined}
                className={cn("flex flex-col items-center rounded-xl border bg-card p-3 text-center wide:px-1", index === current.index && "border-foreground")}
              >
                <RankEmblem
                  whole={index !== current.index}
                  mmr={index === current.index ? record.mmr : index * RANK_SIZE}
                  className={cn("size-16", index > current.index && "opacity-45 grayscale-60")} />
                <p className="mt-2 text-sm font-medium">{index === current.index ? current.name : name}</p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {index * RANK_SIZE}
                  {index === ranks.length - 1 ? "+" : `–${(index + 1) * RANK_SIZE - 1}`}
                </p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-12 wide:mt-8">
          <h2 className="mb-3 font-medium">How it works</h2>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground marker:text-foreground">
            <li>Winning brings 1 to {MAX_MMR_CHANGE} MMR and losing costs as much. Beating a stronger player is worth more.</li>
            <li>MMR never goes below zero, and only battles change it.</li>
            <li>
              You both get each question at the same moment and have {QUESTION_SECONDS} seconds. The next one opens as soon as you have both
              answered.
            </li>
            <li>
              Against the same friend, {RATED_FRIEND_BATTLES} battles in 24 hours count for MMR. After that you can keep playing for fun.
            </li>
            <li>Giving up or leaving counts as a loss.</li>
            <li>Right answers bring XP too, whether you win or lose.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
