import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Trash2 } from "lucide-react";
import { ConfirmDelete } from "@/components/confirm-delete";
import { LoadError, Loading } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { Unavailable } from "@/components/unavailable";
import { PageBud } from "@/features/rewards";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { AddForm } from "./add-form";
import { subjectColors } from "./colors";
import { subjectsQuery, useDeleteSubject, useDeleteTopic } from "./queries";

export function SubjectPage({ id }: { id: string }) {
  const navigate = useNavigate();
  const { data: subjects, isError, refetch } = useQuery(subjectsQuery);
  const removeSubject = useDeleteSubject(id, () => navigate({ to: "/subjects" }));
  const removeTopic = useDeleteTopic();

  if (!subjects) {
    return isError ? (
      <LoadError message="Couldn't load this subject." onRetry={() => void refetch()} />
    ) : (
      <Loading label="Loading subject…" />
    );
  }
  const subject = subjects.find((candidate) => candidate.id === id);
  if (!subject) {
    return (
      <Unavailable title="This subject isn't available">
        <Button asChild>
          <Link to="/subjects">See your subjects</Link>
        </Button>
      </Unavailable>
    );
  }

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-3 text-muted-foreground">
        <Link to="/subjects">
          <ArrowLeft aria-hidden />
          Subjects
        </Link>
      </Button>
      <div className="mt-3 flex items-start justify-between gap-3">
        <h1 className="flex items-start gap-3 text-2xl font-semibold tracking-tight wrap-anywhere">
          <span aria-hidden className={cn("mt-2.5 size-3 shrink-0 rounded-full", subjectColors(subjects).get(id))} />
          <span>
            {subject.name}
            <PageBud small holding="book" />
          </span>
        </h1>
        <ConfirmDelete
          title={`Delete ${subject.name}?`}
          description="Its topics go too. Chats, quizzes and flashcards about them stay, without a topic."
          onConfirm={() => removeSubject.mutate()}
        >
          <Button variant="ghost" size="icon" aria-label="Delete subject" disabled={removeSubject.isPending}>
            <Trash2 aria-hidden />
          </Button>
        </ConfirmDelete>
      </div>
      {(removeSubject.isError || removeTopic.isError) && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          Couldn't delete it. Try again.
        </p>
      )}
      <h2 className="mt-8 mb-3 font-medium">Topics</h2>
      {subject.topics.length > 0 && (
        <ul className="mb-4 divide-y rounded-xl border bg-card">
          {subject.topics.map((topic) => (
            <li key={topic.id} className="flex items-center gap-2 px-4 py-2.5">
              <span className="mr-auto text-sm wrap-anywhere">{topic.name}</span>
              <Button asChild variant="outline" size="sm">
                <Link to="/tutor" search={{ topic: topic.id }} aria-label={`Study ${topic.name}`}>
                  Study
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link to="/quizzes" search={{ topic: topic.id }} aria-label={`Quiz me on ${topic.name}`}>
                  Quiz
                </Link>
              </Button>
              <ConfirmDelete
                title={`Delete ${topic.name}?`}
                description="Chats, quizzes and flashcards about it stay, without a topic."
                onConfirm={() => removeTopic.mutate(topic.id)}
              >
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Delete ${topic.name}`}
                  disabled={removeTopic.isPending}
                >
                  <Trash2 aria-hidden />
                </Button>
              </ConfirmDelete>
            </li>
          ))}
        </ul>
      )}
      <div className="max-w-sm">
        <AddForm label={`New topic in ${subject.name}`} placeholder="New topic" onAdd={(name) => api.createTopic(id, name)} />
      </div>
    </>
  );
}
