import { ApiError } from "@budlearn/api-client";
import { newNameSchema } from "@budlearn/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { subjectsQuery } from "./queries";

interface AddFormProps {
  label: string;
  placeholder?: string;
  autoFocus?: boolean;
  onAdd: (name: string) => Promise<null>;
  onAdded?: () => void;
}

/** Adds a subject or topic by name. */
export function AddForm({ label, placeholder = label, autoFocus, onAdd, onAdded }: AddFormProps) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [invalid, setInvalid] = useState<string>();
  const add = useMutation({
    mutationFn: onAdd,
    onSuccess: async () => {
      setName("");
      await queryClient.invalidateQueries({ queryKey: subjectsQuery.queryKey });
      onAdded?.();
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
          autoFocus={autoFocus}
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
