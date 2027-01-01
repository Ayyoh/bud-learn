import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Shuffle, Users } from "lucide-react";
import { type ReactNode, useState } from "react";
import { EmptyNote } from "@/components/empty-note";
import { LoadError, Loading } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { Avatar, Banner } from "@/features/look";
import { plural } from "@/lib/text";
import { friendsQuery, suggestionsQuery } from "./queries";

interface FriendSuggestionsPageProps {
  /** The window with someone's profile, from another feature. It is closed while `username` is null. */
  profile: (username: string | null, onClose: () => void) => ReactNode;
}

/** A few people the student doesn't know yet, those with friends in common first. Adding one happens on their profile. */
export function FriendSuggestionsPage({ profile }: FriendSuggestionsPageProps) {
  const [opened, setOpened] = useState<string | null>(null);
  const { data, isError, isFetching, refetch } = useQuery(suggestionsQuery);
  const { data: friends } = useQuery(friendsQuery);
  // Those the student has added or blocked since these were picked.
  const known = friends ? [...friends.friends, ...friends.received, ...friends.sent, ...friends.blocked].map(({ username }) => username) : [];
  const people = data?.filter(({ username }) => !known.includes(username));
  return (
    <div data-wide className="mx-auto max-w-[87rem]">
      <Button asChild variant="ghost" size="sm" className="mb-4 -ml-3 text-muted-foreground">
        <Link to="/friends">
          <ArrowLeft aria-hidden />
          Friends
        </Link>
      </Button>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Friend suggestions</h1>
        <Button variant="outline" size="sm" disabled={isFetching} onClick={() => void refetch()}>
          <Shuffle aria-hidden />
          Show others
        </Button>
      </div>
      {people ? (
        people.length > 0 ? (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {people.map(({ username, name, border, avatar, banner, bannerPicture, mutual }) => (
              <li key={username}>
                <button
                  type="button"
                  aria-haspopup="dialog"
                  className="flex h-full w-full flex-col overflow-hidden rounded-xl border bg-card text-left outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
                  onClick={() => setOpened(username)}
                >
                  <Banner banner={banner} picture={bannerPicture} className="h-22" />
                  <span className="flex gap-3 px-4 pb-3">
                    <Avatar name={name} border={border} picture={avatar} className="-mt-6 size-16 text-lg ring-4 ring-card" />
                    <span className="min-w-0 pt-2">
                      <span className="block truncate text-sm font-medium">{name}</span>
                      <span className="block truncate text-xs text-muted-foreground">@{username}</span>
                      {mutual > 0 && (
                        <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                          <Users aria-hidden className="size-3.5 shrink-0" />
                          {plural(mutual, "friend")} in common
                        </span>
                      )}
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
      {profile(opened, () => setOpened(null))}
    </div>
  );
}
