import type { BattleSubject } from "@budlearn/contracts";
import { Swords, X } from "lucide-react";
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { timeZone } from "@/lib/days";
import { cn } from "@/lib/utils";
import { EmptyFighter, FaceOff, Fighter } from "./fighter";
import { useSearch } from "./search";

/** After this long, it is fair to say that nobody is there. */
const QUIET_SECONDS = 45;

interface LobbyProps {
  me: ComponentProps<typeof Fighter>["player"];
  subject: BattleSubject;
  isSearching: boolean;
  onSearching: (isSearching: boolean) => void;
  /** False while the student is busy with another battle. */
  canSearch: boolean;
}

/** The student facing an empty place, with the button that finds someone for it. */
export function Lobby({ me, subject, isSearching, onSearching, canSearch }: LobbyProps) {
  if (isSearching) return <Searching me={me} subject={subject} onStop={() => onSearching(false)} />;
  return (
    <FaceOff
      me={<Fighter player={me} isMe />}
      opponent={<EmptyFighter label="Opponent" />}
      action={
        <Button aria-label="Find an opponent" disabled={!canSearch} className={round} onClick={() => onSearching(true)}>
          <Swords aria-hidden className="size-5 sm:size-6" />
          Find
        </Button>
      }
    />
  );
}

const round = "size-15 flex-col gap-0.5 rounded-full p-0 text-xs font-semibold sm:size-20 sm:text-sm";

function Searching({ me, subject, onStop }: { me: LobbyProps["me"]; subject: BattleSubject; onStop: () => void }) {
  const { seconds, time, isOffline, stop, isStopping } = useSearch({ subject, friend: false, timeZone: timeZone() }, onStop);
  return (
    <>
      <FaceOff
        me={<Fighter player={me} isMe />}
        opponent={<EmptyFighter label="Searching…" note={time} isSearching />}
        action={
          <span className="relative">
            <span aria-hidden className="absolute -inset-1.5 animate-spin rounded-full border-3 border-muted border-t-foreground" />
            <Button autoFocus variant="outline" aria-label="Cancel the search" disabled={isStopping} className={cn(round, "relative")} onClick={stop}>
              <X aria-hidden className="size-5 sm:size-6" />
              Cancel
            </Button>
          </span>
        }
      />
      {isOffline ? (
        <p role="alert" className="mt-3 text-center text-sm text-destructive">
          Couldn't reach BudLearn. Trying again…
        </p>
      ) : (
        seconds >= QUIET_SECONDS && (
          <p role="status" className="mt-3 text-center text-sm text-muted-foreground">
            Nobody else is looking right now. Keep waiting, or cancel and battle a friend.
          </p>
        )
      )}
    </>
  );
}
