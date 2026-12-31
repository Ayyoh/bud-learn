import { useQuery } from "@tanstack/react-query";
import { Shuffle } from "lucide-react";
import { EmptyNote } from "@/components/empty-note";
import { LoadError, Loading } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { Avatar, Banner } from "@/features/look";
import { randomPeopleQuery } from "./queries";

interface RandomPeopleProps {
  /** Usernames of those the student has added or blocked since these were picked. */
  known: string[];
  onOpen: (username: string) => void;
}

/** A few people the student doesn't know yet. Adding one happens on their profile. */
export function RandomPeople({ known, onOpen }: RandomPeopleProps) {
  const { data, isError, isFetching, refetch } = useQuery(randomPeopleQuery);
  const people = data?.filter(({ username }) => !known.includes(username));
  return (
    <section className="mt-10">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-medium">People you might like</h2>
        <Button variant="ghost" size="sm" className="text-muted-foreground" disabled={isFetching} onClick={() => void refetch()}>
          <Shuffle aria-hidden />
          Show others
        </Button>
      </div>
      {people ? (
        people.length > 0 ? (
          <ul className="grid gap-3 sm:grid-cols-2">
            {people.map(({ username, name, border, avatar, banner, bannerPicture }) => (
              <li key={username}>
                <button
                  type="button"
                  aria-haspopup="dialog"
                  className="block w-full overflow-hidden rounded-xl border bg-card text-left outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
                  onClick={() => onOpen(username)}
                >
                  <Banner banner={banner} picture={bannerPicture} className="h-22" />
                  <span className="flex gap-3 px-4 pb-3">
                    <Avatar name={name} border={border} picture={avatar} className="-mt-6 size-16 text-lg ring-4 ring-card" />
                    <span className="min-w-0 pt-2">
                      <span className="block truncate text-sm font-medium">{name}</span>
                      <span className="block truncate text-xs text-muted-foreground">@{username}</span>
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyNote>Nobody new right now. Send your link to someone you know.</EmptyNote>
        )
      ) : isError ? (
        <LoadError message="Couldn't load people." onRetry={() => void refetch()} />
      ) : (
        <Loading label="Loading people…" />
      )}
    </section>
  );
}
