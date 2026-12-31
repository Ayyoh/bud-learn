import type { Friend, Friends, Person, Relation } from "@budlearn/contracts";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Check, Copy } from "lucide-react";
import { type ReactNode, useState } from "react";
import { EmptyNote } from "@/components/empty-note";
import { LoadError, Loading } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { PageBud } from "@/features/rewards";
import { PeopleSearch } from "./people-search";
import { PersonRow } from "./person-row";
import { liveFriendsQuery } from "./queries";
import { RandomPeople } from "./random-people";
import { RelationActions } from "./relation-actions";

interface FriendsPageProps {
  /** What friends sent, which another feature shows. */
  shared: ReactNode;
  /** The week's XP of the student and their friends, from another feature too. */
  ranking: (onOpen: (username: string) => void) => ReactNode;
  /** The window with someone's profile, also from another feature. It is closed while `username` is null. */
  profile: (username: string | null, onClose: () => void) => ReactNode;
}

export function FriendsPage({ shared, ranking, profile }: FriendsPageProps) {
  const [opened, setOpened] = useState<string | null>(null);
  const { data: friends, isError, refetch } = useQuery(liveFriendsQuery);
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">
        Friends
        <PageBud holding="bubble" />
      </h1>
      <p className="mt-2 text-muted-foreground">Meet other students, battle them, and share quizzes and flashcards.</p>
      {friends ? (
        <Lists friends={friends} shared={shared} ranking={ranking(setOpened)} onOpen={setOpened} />
      ) : isError ? (
        <LoadError message="Couldn't load your friends." onRetry={() => void refetch()} />
      ) : (
        <Loading label="Loading friends…" />
      )}
      {profile(opened, () => setOpened(null))}
    </>
  );
}

interface ListsProps {
  friends: Friends;
  shared: ReactNode;
  ranking: ReactNode;
  onOpen: (username: string) => void;
}

function Lists({ friends: { username, friends, received, sent, blocked }, shared, ranking, onOpen }: ListsProps) {
  const known = [...friends, ...received, ...sent, ...blocked].map((person) => person.username);
  return (
    <>
      <OwnUsername username={username} />
      <PeopleSearch onOpen={onOpen}>
        <People title="Friend requests" people={received} relation="received" onOpen={onOpen} />
        {shared}
        <section className="mt-10">
          <h2 className="mb-3 font-medium">
            Your friends {friends.length > 0 && <span className="text-muted-foreground tabular-nums">{friends.length}</span>}
          </h2>
          {friends.length > 0 ? (
            <PeopleList people={friends} relation="friends" onOpen={onOpen} />
          ) : (
            <EmptyNote>No friends yet. Open someone's profile to add them, or send your link.</EmptyNote>
          )}
        </section>
        {ranking}
        <RandomPeople known={known} onOpen={onOpen} />
        <People title="Waiting for an answer" people={sent} relation="sent" onOpen={onOpen} />
        <People title="Blocked" people={blocked} relation="blocked" onOpen={onOpen} />
      </PeopleSearch>
    </>
  );
}

interface PeopleProps {
  people: (Person | Friend)[];
  relation: Relation;
  onOpen: (username: string) => void;
}

function People({ title, ...list }: PeopleProps & { title: string }) {
  if (list.people.length === 0) return null;
  return (
    <section className="mt-10">
      <h2 className="mb-3 font-medium">{title}</h2>
      <PeopleList {...list} />
    </section>
  );
}

const PeopleList = ({ people, relation, onOpen }: PeopleProps) => (
  <ul className="divide-y rounded-xl border bg-card">
    {people.map((person) => (
      <PersonRow key={person.username} person={person} online={"online" in person && person.online} onOpen={() => onOpen(person.username)}>
        <RelationActions person={person} relation={relation} />
      </PersonRow>
    ))}
  </ul>
);

function OwnUsername({ username }: { username: string }) {
  const link = `${window.location.origin}/people/${username}`;
  const copy = useMutation({ mutationFn: () => navigator.clipboard.writeText(link) });
  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm wrap-anywhere">
          <span className="text-muted-foreground">You are</span> <span className="font-medium">@{username}</span>
        </p>
        <Button variant="outline" size="sm" onClick={() => copy.mutate()}>
          {copy.isSuccess ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copy.isSuccess ? "Copied" : "Copy your link"}
        </Button>
      </div>
      {copy.isError && <p className="mt-2 text-sm text-muted-foreground wrap-anywhere">{link}</p>}
    </div>
  );
}
