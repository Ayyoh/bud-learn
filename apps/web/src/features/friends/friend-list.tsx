import type { Friend } from "@budlearn/contracts";
import { Search } from "lucide-react";
import { useState } from "react";
import { EmptyNote } from "@/components/empty-note";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PersonRow } from "./person-row";
import { RelationActions } from "./relation-actions";

/** How many show before the student asks for all. Those who are online come first. */
const SHOWN = 10;

/** The student's friends. A long list starts short and can be searched. */
export function FriendList({ friends, onOpen }: { friends: Friend[]; onOpen: (username: string) => void }) {
  const [showsAll, setShowsAll] = useState(false);
  const [typed, setTyped] = useState("");
  const isLong = friends.length > SHOWN;
  const text = isLong ? typed.trim().replace(/^@/, "").toLowerCase() : "";
  const found = friends.filter(({ name, username }) => name.toLowerCase().includes(text) || username.includes(text));
  const shown = showsAll || text ? found : found.slice(0, SHOWN);
  return (
    <section className="mt-10">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className="font-medium">
          Your friends {friends.length > 0 && <span className="text-muted-foreground tabular-nums">{friends.length}</span>}
        </h2>
        {isLong && (
          <div className="relative w-full sm:w-56">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              aria-label="Search your friends"
              placeholder="Search your friends"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              className="h-8 pl-9"
            />
          </div>
        )}
      </div>
      {shown.length > 0 ? (
        <ul className="divide-y rounded-xl border bg-card min-[110rem]:grid min-[110rem]:grid-cols-2 min-[110rem]:gap-3 min-[110rem]:divide-y-0 min-[110rem]:border-0 min-[110rem]:bg-transparent min-[110rem]:*:rounded-xl min-[110rem]:*:border min-[110rem]:*:bg-card">
          {shown.map((person) => (
            <PersonRow key={person.username} person={person} online={person.online} onOpen={() => onOpen(person.username)}>
              <RelationActions person={person} relation="friends" />
            </PersonRow>
          ))}
        </ul>
      ) : (
        <EmptyNote>
          {text ? "None of your friends match that." : "No friends yet. Look at the friend suggestions, or send your link to someone you know."}
        </EmptyNote>
      )}
      {isLong && !text && (
        <Button variant="ghost" size="sm" className="mt-2" aria-expanded={showsAll} onClick={() => setShowsAll(!showsAll)}>
          {showsAll ? "Show fewer" : `Show all ${friends.length}`}
        </Button>
      )}
    </section>
  );
}
