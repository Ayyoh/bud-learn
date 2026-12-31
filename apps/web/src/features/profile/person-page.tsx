import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { LoadError, Loading } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { Unavailable } from "@/components/unavailable";
import { personQuery, RelationActions } from "@/features/friends";
import { isNotFound } from "@/lib/errors";
import { PersonCard } from "./person-card";
import { PersonWindow } from "./person-window";

/** Another student's profile, as far as they let this one see it. */
export function PersonPage({ username }: { username: string }) {
  const [opened, setOpened] = useState<string | null>(null);
  const { data: person, error, refetch } = useQuery({ ...personQuery(username), refetchOnMount: "always" });
  if (!person) {
    if (isNotFound(error)) {
      return (
        <Unavailable title="Nobody has this username">
          <Button asChild>
            <Link to="/friends">See your friends</Link>
          </Button>
        </Unavailable>
      );
    }
    if (error) return <LoadError message="Couldn't load this profile." onRetry={() => void refetch()} />;
    return <Loading label="Loading profile…" />;
  }
  const { relation, canAsk, card } = person;
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm" className="-ml-3 text-muted-foreground">
          <Link to="/friends">
            <ArrowLeft aria-hidden />
            Friends
          </Link>
        </Button>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {relation === "self" ? (
            <p className="text-sm text-muted-foreground">This is you</p>
          ) : (
            <RelationActions person={{ username, name: card.name }} relation={relation} canAsk={canAsk} />
          )}
        </div>
      </div>
      <PersonCard {...person} onOpen={setOpened} />
      <PersonWindow username={opened} onClose={() => setOpened(null)} />
    </>
  );
}
