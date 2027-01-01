import type { ProfileCard } from "@budlearn/contracts";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/features/look";
import { plural } from "@/lib/text";
import { Section } from "./section";

type Rival = NonNullable<ProfileCard["rivals"]>[number];

const SHOWN = 3;

interface RivalsProps {
  rivals: Rival[];
  /** Opens a rival's own profile. */
  onOpen: (username: string) => void;
}

/** How the owner of the profile did against each friend. The student who is looking comes first. */
export function Rivals({ rivals, onOpen }: RivalsProps) {
  const [showsAll, setShowsAll] = useState(false);
  const sorted = [...rivals].sort((a, b) => Number(b.isMe) - Number(a.isMe));
  return (
    <Section title="Battles with friends" className="@4xl:mt-4">
      <ul className="divide-y overflow-hidden rounded-xl border bg-card">
        {(showsAll ? sorted : sorted.slice(0, SHOWN)).map((rival) => (
          <li key={rival.username}>
            {rival.isMe ? (
              <div className="flex items-center gap-3 px-4 py-2">
                <Row rival={rival} />
              </div>
            ) : (
              <button
                type="button"
                className="flex w-full items-center gap-3 px-4 py-2 text-left outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
                onClick={() => onOpen(rival.username)}
              >
                <Row rival={rival} />
              </button>
            )}
          </li>
        ))}
      </ul>
      {rivals.length > SHOWN && (
        <Button variant="ghost" size="sm" className="mt-2" aria-expanded={showsAll} onClick={() => setShowsAll(!showsAll)}>
          {showsAll ? "Show fewer" : `Show all ${rivals.length}`}
        </Button>
      )}
    </Section>
  );
}

function Row({ rival: { name, border, avatar, wins, losses, draws, isMe } }: { rival: Rival }) {
  return (
    <>
      <Avatar name={name} border={border} picture={avatar} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{isMe ? `${name} (you)` : name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {wins} won · {losses} lost{draws > 0 && ` · ${plural(draws, "draw")}`}
        </span>
      </span>
      <span aria-hidden className="shrink-0 text-sm font-semibold tabular-nums">
        {wins} – {losses}
      </span>
    </>
  );
}
