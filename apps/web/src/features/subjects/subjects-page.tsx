import type { Subject } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Plus, X } from "lucide-react";
import { useState } from "react";
import { LoadError, Loading } from "@/components/query-state";
import { SortableList } from "@/components/sortable-list";
import { Button } from "@/components/ui/button";
import { PageBud } from "@/features/rewards";
import { api } from "@/lib/api";
import { useListOrder } from "@/lib/use-list-order";
import { cn } from "@/lib/utils";
import { AddForm } from "./add-form";
import { subjectColors } from "./colors";
import { subjectsQuery } from "./queries";

const card = "min-h-32 wide:min-h-44 rounded-2xl border bg-card shadow-sm";
const interactive = "outline-none transition-shadow hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50";

export function SubjectsPage() {
  const { data: subjects, isError, refetch } = useQuery(subjectsQuery);
  const order = useListOrder("subjects", subjectsQuery.queryKey);
  const colors = subjectColors(subjects ?? []);
  return (
    <div data-wide>
      <h1 className="text-2xl font-semibold tracking-tight">
        Subjects
        <PageBud holding="book" />
      </h1>
      <p className="mt-2 text-muted-foreground">The tutor adds subjects here as you chat. You can also add your own.</p>
      {subjects ? (
        <div className="mt-8">
          <SortableList
            label="Your subjects"
            items={subjects}
            nameOf={({ name }) => name}
            className="grid grid-cols-1 gap-4 *:*:rounded-2xl min-[26rem]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 wide:gap-5 min-[110rem]:grid-cols-5"
            liftedClassName=""
            before={
              <li>
                <AddCard />
              </li>
            }
            {...order}
          >
            {(subject) => <SubjectCard subject={subject} color={colors.get(subject.id)} />}
          </SortableList>
        </div>
      ) : isError ? (
        <LoadError message="Couldn't load your subjects." onRetry={() => void refetch()} />
      ) : (
        <Loading label="Loading subjects…" />
      )}
    </div>
  );
}

function SubjectCard({ subject: { id, name, topics }, color }: { subject: Subject; color: string | undefined }) {
  return (
    <Link to="/subjects/$id" params={{ id }} className={cn("flex h-full flex-col overflow-hidden", card, interactive)}>
      <span aria-hidden className={cn("h-13 shrink-0 wide:h-22", color)} />
      <span className="px-4 py-3.5 wide:px-5 wide:py-4">
        <span className="line-clamp-2 font-semibold wrap-anywhere">{name}</span>
        <span className="block text-sm text-muted-foreground">
          {topics.length} {topics.length === 1 ? "topic" : "topics"}
        </span>
      </span>
    </Link>
  );
}

function AddCard() {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button
        type="button"
        aria-label="New subject"
        title="New subject"
        onClick={() => setOpen(true)}
        className={cn("flex h-full w-full items-center justify-center", card, interactive)}
      >
        <Plus aria-hidden className="size-6" />
      </button>
    );
  }
  return (
    <div
      className={cn("h-full p-4", card)}
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpen(false);
      }}
    >
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-medium">New subject</h2>
        <Button variant="ghost" size="icon-xs" aria-label="Cancel" onClick={() => setOpen(false)}>
          <X aria-hidden />
        </Button>
      </div>
      <AddForm autoFocus label="New subject" placeholder="Name" onAdd={api.createSubject} onAdded={() => setOpen(false)} />
    </div>
  );
}
