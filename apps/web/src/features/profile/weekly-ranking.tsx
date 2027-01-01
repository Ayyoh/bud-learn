import type { WeeklyRanking as Ranking } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { Crown } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/features/look";
import { cn } from "@/lib/utils";
import { weeklyRankingQuery } from "./queries";

/** How many show before the student asks for all. */
const SHOWN = 5;

/** Students by their XP, with everyone's place. */
export const RankingList = ({ people, onOpen }: { people: Ranking; onOpen: (username: string) => void }) => (
  <ol className="divide-y overflow-hidden rounded-xl border bg-card">
    {people.map((person) => (
      <Row key={person.username} person={person} onOpen={() => onOpen(person.username)} />
    ))}
  </ol>
);

/** The student among their friends by this week's XP. Not there without friends to compare with. */
export function WeeklyRanking({ onOpen }: { onOpen: (username: string) => void }) {
  const [showsAll, setShowsAll] = useState(false);
  // Counted again on every visit, because both the student and their friends keep earning.
  const { data = [] } = useQuery({ ...weeklyRankingQuery, refetchOnMount: "always" });
  if (data.length < 2) return null;
  // The student always sees where they are.
  const shown = showsAll ? data : data.filter(({ isMe }, index) => index < SHOWN || isMe);
  return (
    <section className="mt-10">
      <h2 className="font-medium">This week</h2>
      <p className="mt-1 mb-3 text-sm text-muted-foreground">
        Who earned the most XP. It starts again every Monday. Friends who hide their XP or activity aren't in it.
      </p>
      <RankingList people={shown} onOpen={onOpen} />
      {data.length > shown.length && (
        <Button variant="ghost" size="sm" className="mt-2" onClick={() => setShowsAll(true)}>
          Show all {data.length}
        </Button>
      )}
    </section>
  );
}

function Row({ person: { name, border, avatar, xp, place, isMe }, onOpen }: { person: Ranking[number]; onOpen: () => void }) {
  const isFirst = place === 1 && xp > 0;
  return (
    <li>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={onOpen}
        className={cn(
          "flex w-full items-center gap-3 px-4 py-3 text-left text-sm outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset",
          isMe && "bg-muted font-medium",
        )}
      >
        <span className="flex w-6 shrink-0 justify-center text-muted-foreground tabular-nums">
          {isFirst ? (
            <>
              <Crown aria-hidden className="size-5 text-coin" />
              <span className="sr-only">1</span>
            </>
          ) : (
            place
          )}
        </span>
        <Avatar name={name} border={border} picture={avatar} />
        <span className="min-w-0 flex-1 truncate">{isMe ? `${name} (you)` : name}</span>
        <span className="shrink-0 tabular-nums">{xp.toLocaleString()} XP</span>
      </button>
    </li>
  );
}
