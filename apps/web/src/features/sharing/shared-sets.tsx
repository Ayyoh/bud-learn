import type { SharedSet } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Layers, ListChecks } from "lucide-react";
import { LoadError } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { formatMoment } from "@/lib/days";
import { errorMessage } from "@/lib/errors";
import { plural } from "@/lib/text";
import { sharedSetsQuery, useAnswerShared } from "./queries";

/** Quizzes and decks from friends, until the student adds or declines them. Nothing shows when there are none. */
export function SharedSets() {
  const { data: sets = [], isError, refetch } = useQuery({ ...sharedSetsQuery, refetchOnMount: "always" });
  if (isError) return <LoadError message="Couldn't load what friends shared." onRetry={() => void refetch()} />;
  if (sets.length === 0) return null;
  return (
    <section id="shared" className="mt-10 scroll-mt-20">
      <h2 className="mb-3 font-medium">Shared with you</h2>
      <ul className="divide-y rounded-xl border bg-card">
        {sets.map((set) => (
          <SharedRow key={set.id} set={set} />
        ))}
      </ul>
    </section>
  );
}

function SharedRow({ set: { id, kind, title, size, from, sharedAt } }: { set: SharedSet }) {
  const navigate = useNavigate();
  const { add, dismiss, isBusy, error } = useAnswerShared({ sharedId: id }, (added) =>
    navigate({ to: added.kind === "quiz" ? "/quizzes/$id" : "/flashcards/$id", params: { id: added.id } }),
  );
  const Icon = kind === "quiz" ? ListChecks : Layers;
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
      <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-40 flex-1">
        <p className="text-sm font-medium wrap-anywhere">{title}</p>
        <p className="text-xs text-muted-foreground">
          {plural(size, kind === "quiz" ? "question" : "card")} · From {from.name} · {formatMoment(sharedAt)}
        </p>
      </div>
      <Button size="sm" disabled={isBusy} aria-label={`Add ${title} to your library`} onClick={() => add.mutate()}>
        {add.isPending ? "Adding…" : "Add"}
      </Button>
      <Button size="sm" variant="ghost" disabled={isBusy} aria-label={`Decline ${title}`} onClick={() => dismiss.mutate()}>
        No thanks
      </Button>
      {error && (
        <p role="alert" className="basis-full text-sm text-destructive">
          {errorMessage(error, "That didn't work. Try again.")}
        </p>
      )}
    </li>
  );
}
