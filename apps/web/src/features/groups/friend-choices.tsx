import type { Friend } from "@budlearn/contracts";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Avatar } from "@/features/look";

/** A search only helps from about this many. */
const LONG = 8;

interface FriendChoicesProps {
  friends: Friend[];
  /** Usernames. */
  selected: string[];
  onChange: (selected: string[]) => void;
  /** How many more can be chosen in all. */
  max: number;
}

/** Friends to pick from, any number of them. */
export function FriendChoices({ friends, selected, onChange, max }: FriendChoicesProps) {
  const [typed, setTyped] = useState("");
  const text = typed.trim().replace(/^@/, "").toLowerCase();
  const found = friends.filter(({ name, username }) => name.toLowerCase().includes(text) || username.includes(text));
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">Friends</legend>
      {friends.length > LONG && (
        <Input type="search" aria-label="Search your friends" placeholder="Search your friends" value={typed} onChange={(event) => setTyped(event.target.value)} className="mb-2" />
      )}
      <ul className="max-h-72 divide-y overflow-y-auto rounded-xl border bg-card">
        {found.map(({ username, name, border, avatar }) => {
          const isChosen = selected.includes(username);
          return (
            <li key={username}>
              <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-accent has-disabled:cursor-not-allowed has-disabled:opacity-50">
                <input
                  type="checkbox"
                  checked={isChosen}
                  disabled={!isChosen && selected.length >= max}
                  onChange={() => onChange(isChosen ? selected.filter((other) => other !== username) : [...selected, username])}
                  className="size-4 shrink-0 accent-foreground"
                />
                <Avatar name={name} border={border} picture={avatar} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{name}</span>
                  <span className="block truncate text-xs text-muted-foreground">@{username}</span>
                </span>
              </label>
            </li>
          );
        })}
        {found.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted-foreground">Nobody matches that.</li>}
      </ul>
    </fieldset>
  );
}
