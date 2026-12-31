import type { Friends, Person, Relation } from "@budlearn/contracts";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Check, Copy } from "lucide-react";
import type { ReactNode } from "react";
import { EmptyNote } from "@/components/empty-note";
import { LoadError, Loading } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { PageBud } from "@/features/rewards";
import { AddFriendForm } from "./add-friend-form";
import { PersonRow } from "./person-row";
import { friendsQuery } from "./queries";
import { RelationActions } from "./relation-actions";
import { UsernameForm } from "./username-form";

/** `shared` is what friends sent, which another feature shows. */
export function FriendsPage({ shared }: { shared: ReactNode }) {
  // What others did since the last visit has to show.
  const { data: friends, isError, refetch } = useQuery({ ...friendsQuery, refetchOnMount: "always" });
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">
        Friends
        <PageBud holding="bubble" />
      </h1>
      <p className="mt-2 text-muted-foreground">Battle each other, and share quizzes and flashcards.</p>
      {friends ? (
        friends.username === null ? (
          <section className="mt-8 max-w-md rounded-xl border bg-card p-5">
            <h2 className="font-medium">First, choose a username</h2>
            <p className="mt-1 mb-4 text-sm text-muted-foreground">
              Until you have one, nobody can find you. You can change it later in Settings.
            </p>
            <UsernameForm current={null} />
          </section>
        ) : (
          <Lists friends={friends} username={friends.username} shared={shared} />
        )
      ) : isError ? (
        <LoadError message="Couldn't load your friends." onRetry={() => void refetch()} />
      ) : (
        <Loading label="Loading friends…" />
      )}
    </>
  );
}

function Lists({ friends: { friends, received, sent, blocked }, username, shared }: { friends: Friends; username: string; shared: ReactNode }) {
  return (
    <>
      <section aria-label="Find each other" className="mt-8 grid gap-6 rounded-xl border bg-card p-5 sm:grid-cols-2">
        <AddFriendForm />
        <OwnUsername username={username} />
      </section>
      <People title="Friend requests" people={received} relation="received" />
      {shared}
      <section className="mt-10">
        <h2 className="mb-3 font-medium">
          Your friends {friends.length > 0 && <span className="text-muted-foreground tabular-nums">{friends.length}</span>}
        </h2>
        {friends.length > 0 ? (
          <PeopleList people={friends} relation="friends" />
        ) : (
          <EmptyNote>No friends yet. Send someone your link, or add them by their username.</EmptyNote>
        )}
      </section>
      <People title="Waiting for an answer" people={sent} relation="sent" />
      <People title="Blocked" people={blocked} relation="blocked" />
    </>
  );
}

interface PeopleProps {
  people: Person[];
  relation: Relation;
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

const PeopleList = ({ people, relation }: PeopleProps) => (
  <ul className="divide-y rounded-xl border bg-card">
    {people.map((person) => (
      <PersonRow key={person.username} person={person}>
        <RelationActions person={person} relation={relation} />
      </PersonRow>
    ))}
  </ul>
);

function OwnUsername({ username }: { username: string }) {
  const link = `${window.location.origin}/people/${username}`;
  const copy = useMutation({ mutationFn: () => navigator.clipboard.writeText(link) });
  return (
    <div>
      <p className="text-sm leading-none font-medium">Your username</p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <p className="font-medium wrap-anywhere">@{username}</p>
        <Button variant="outline" size="sm" onClick={() => copy.mutate()}>
          {copy.isSuccess ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copy.isSuccess ? "Copied" : "Copy your link"}
        </Button>
      </div>
      {copy.isError && <p className="mt-2 text-sm text-muted-foreground wrap-anywhere">{link}</p>}
    </div>
  );
}
