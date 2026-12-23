import { type NewStudySet, newStudySetSchema, type Subject } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { type FormEvent, type ReactNode, useId, useState } from "react";
import { FormField } from "@/components/form-field";
import { NativeSelect } from "@/components/native-select";
import { Loading, LoadError } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { documentsQuery } from "@/features/documents/queries";
import { subjectsQuery } from "@/features/subjects/queries";
import type { StudySearch } from "./search";

const CUSTOM = "custom";

interface StudyFormProps {
  initial: StudySearch;
  submitLabel: string;
  pending: boolean;
  problem: string | null;
  onSubmit: (set: NewStudySet) => void;
  /** Settings particular to quizzes or flashcards. */
  children: ReactNode;
}

/** Chooses what a quiz or deck is about. */
export function StudyForm(props: StudyFormProps) {
  const documents = useQuery(documentsQuery);
  const subjects = useQuery(subjectsQuery);
  if (documents.data && subjects.data) {
    const ready = documents.data.filter(({ status }) => status === "ready");
    return <Fields {...props} documents={ready} subjects={subjects.data} />;
  }
  if (documents.isError || subjects.isError) {
    const retry = () => void Promise.all([documents.refetch(), subjects.refetch()]);
    return <LoadError message="Couldn't load your documents and topics." onRetry={retry} />;
  }
  return <Loading label="Loading…" />;
}

interface FieldsProps extends StudyFormProps {
  documents: { id: string; name: string }[];
  subjects: Subject[];
}

function Fields({ initial, submitLabel, pending, problem, onSubmit, children, documents, subjects }: FieldsProps) {
  const id = useId();
  const withTopics = subjects.filter(({ topics }) => topics.length > 0);
  const [choice, setChoice] = useState(() => {
    if (documents.some((document) => document.id === initial.document)) return `document:${initial.document}`;
    if (withTopics.some(({ topics }) => topics.some((topic) => topic.id === initial.topic))) return `topic:${initial.topic}`;
    return documents[0] ? `document:${documents[0].id}` : CUSTOM;
  });
  const [invalid, setInvalid] = useState<{ field: string; message: string }>();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    const [kind, chosenId] = choice.split(":");
    const source =
      kind === "document"
        ? { kind, documentId: chosenId }
        : kind === "topic"
          ? { kind, topicId: chosenId }
          : { kind, text: data.get("text") };
    const parsed = newStudySetSchema.safeParse({ source, focus: data.get("focus") });
    const issue = parsed.error?.issues[0];
    setInvalid(issue && { field: String(issue.path[0]), message: issue.message });
    if (parsed.success) onSubmit(parsed.data);
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-5 rounded-xl border bg-card p-5">
      <div className="space-y-2">
        <Label htmlFor={`${id}-source`}>What to study</Label>
        <NativeSelect
          id={`${id}-source`}
          value={choice}
          onChange={(event) => setChoice(event.target.value)}
          className="w-full"
        >
          {documents.length > 0 && (
            <optgroup label="Your documents">
              {documents.map(({ id, name }) => (
                <option key={id} value={`document:${id}`}>
                  {name}
                </option>
              ))}
            </optgroup>
          )}
          {withTopics.map(({ id, name, topics }) => (
            <optgroup key={id} label={name}>
              {topics.map((topic) => (
                <option key={topic.id} value={`topic:${topic.id}`}>
                  {topic.name}
                </option>
              ))}
            </optgroup>
          ))}
          <option value={CUSTOM}>Something else…</option>
        </NativeSelect>
      </div>
      {choice === CUSTOM && (
        <FormField
          label="Topic"
          name="text"
          placeholder="For example, the water cycle"
          error={invalid?.field === "source" ? invalid.message : undefined}
        />
      )}
      <FormField
        label="Focus (optional)"
        name="focus"
        defaultValue={initial.focus}
        placeholder="For example, only the key dates"
        error={invalid?.field === "focus" ? invalid.message : undefined}
      />
      {children}
      {problem && (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {submitLabel}
      </Button>
    </form>
  );
}
