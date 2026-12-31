import { SEARCH_MAX } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PersonRow } from "./person-row";
import { peopleSearchQuery } from "./queries";

/** Long enough not to ask for every letter. */
const PAUSE_MS = 250;

interface PeopleSearchProps {
  onOpen: (username: string) => void;
  /** Shows while nothing is being searched for. */
  children: ReactNode;
}

/** Finds people by name or username, with the closest ones first. */
export function PeopleSearch({ onOpen, children }: PeopleSearchProps) {
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  const text = typed.trim();
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text), text ? PAUSE_MS : 0);
    return () => clearTimeout(timer);
  }, [text]);
  const { data: people, isError, isPlaceholderData } = useQuery(peopleSearchQuery(search));
  const isCurrent = search === text && !isPlaceholderData;
  return (
    <>
      <section aria-label="Find people" className="mt-6">
        <Label htmlFor="find-people">Find people</Label>
        <div className="relative mt-2">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="find-people"
            type="search"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            placeholder="Name or username"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={SEARCH_MAX}
            className="pl-9"
          />
        </div>
        {text !== "" && (
          <div className="mt-3">
            <p role="status" className="text-sm text-muted-foreground not-empty:mb-3">
              {isError
                ? "Couldn't search. Check your connection."
                : isCurrent && people?.length === 0
                  ? "Nobody found. Check the spelling."
                  : !people && "Searching…"}
            </p>
            {people && people.length > 0 && (
              <ul aria-label="Search results" className="divide-y rounded-xl border bg-card">
                {people.map((person) => (
                  <PersonRow key={person.username} person={person} onOpen={() => onOpen(person.username)} />
                ))}
              </ul>
            )}
          </div>
        )}
      </section>
      {text === "" && children}
    </>
  );
}
