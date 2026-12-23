import { ApiError } from "@budlearn/api-client";
import { newNameSchema, type Subject } from "@budlearn/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Plus, Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { ConfirmDelete } from "@/components/confirm-delete";
import { Loading, LoadError } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { subjectsQuery } from "@/features/subjects/queries";
import { conversationsQuery } from "@/features/tutor/queries";
import { api } from "@/lib/api";

export const Route = createFileRoute("/_app/subjects")({ component: SubjectsPage });

function SubjectsPage() {
  const { data: subjects, isError, refetch } = useQuery(subjectsQuery);
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Subjects</h1>
      <p className="mt-2 text-muted-foreground">
        The tutor adds topics here as you chat. You can also add your own.
      </p>
      <div className="mt-8 max-w-sm">
        <AddForm label="New subject" onAdd={api.createSubject} />
      </div>
      {subjects ? (
        <div className="mt-8 space-y-4">
          {subjects.length === 0 && (
            <p className="rounded-xl border border-dashed px-6 py-12 text-center text-sm text-muted-foreground">
              No subjects yet
            </p>
          )}
          {subjects.map((subject) => (
            <SubjectCard key={subject.id} subject={subject} />
          ))}
        </div>
      ) : isError ? (
        <LoadError message="Couldn't load your subjects." onRetry={() => void refetch()} />
      ) : (
        <Loading label="Loading subjects…" />
      )}
    </>
  );
}

function SubjectCard({ subject }: { subject: Subject }) {
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: (deletion: () => Promise<null>) => deletion(),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: subjectsQuery.queryKey }),
        queryClient.invalidateQueries({ queryKey: conversationsQuery.queryKey }),
      ]),
  });

  return (
    <section className="rounded-xl border bg-card p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-medium wrap-anywhere">{subject.name}</h2>
        <ConfirmDelete
          title={`Delete ${subject.name}?`}
          description="Its topics go too. Chats, quizzes and flashcards about them stay, without a topic."
          onConfirm={() => remove.mutate(() => api.deleteSubject(subject.id))}
        >
          <Button variant="ghost" size="icon" aria-label={`Delete ${subject.name}`} disabled={remove.isPending}>
            <Trash2 aria-hidden />
          </Button>
        </ConfirmDelete>
      </div>
      <ul className="my-3 divide-y">
        {subject.topics.map((topic) => (
          <li key={topic.id} className="flex items-center gap-2 py-1.5">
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
              onConfirm={() => remove.mutate(() => api.deleteTopic(topic.id))}
            >
              <Button variant="ghost" size="icon-sm" aria-label={`Delete ${topic.name}`} disabled={remove.isPending}>
                <Trash2 aria-hidden />
              </Button>
            </ConfirmDelete>
          </li>
        ))}
      </ul>
      {remove.isError && (
        <p role="alert" className="mb-3 text-sm text-destructive">
          Couldn't delete it. Try again.
        </p>
      )}
      <AddForm label={`New topic in ${subject.name}`} placeholder="New topic" onAdd={(name) => api.createTopic(subject.id, name)} />
    </section>
  );
}

interface AddFormProps {
  label: string;
  placeholder?: string;
  onAdd: (name: string) => Promise<null>;
}

function AddForm({ label, placeholder = label, onAdd }: AddFormProps) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [invalid, setInvalid] = useState<string>();
  const add = useMutation({
    mutationFn: onAdd,
    onSuccess: async () => {
      setName("");
      await queryClient.invalidateQueries({ queryKey: subjectsQuery.queryKey });
    },
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (add.isPending) return;
    add.reset();
    const parsed = newNameSchema.safeParse({ name });
    setInvalid(parsed.error?.issues[0]?.message);
    if (parsed.success) add.mutate(parsed.data.name);
  }

  const problem =
    invalid ?? (add.error && (add.error instanceof ApiError ? add.error.message : "Couldn't add it. Try again."));
  return (
    <form noValidate onSubmit={handleSubmit}>
      <div className="flex gap-2">
        <Input
          aria-label={label}
          aria-invalid={problem ? true : undefined}
          placeholder={placeholder}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <Button type="submit" variant="secondary" disabled={add.isPending}>
          <Plus aria-hidden />
          Add
        </Button>
      </div>
      {problem && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {problem}
        </p>
      )}
    </form>
  );
}
