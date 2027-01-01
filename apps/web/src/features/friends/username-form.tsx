import { USERNAME_MAX, usernameSchema } from "@budlearn/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { friendsQuery } from "./queries";

/** Changes the student's username. */
export function UsernameForm({ current }: { current: string }) {
  const queryClient = useQueryClient();
  const [invalid, setInvalid] = useState<string>();
  const save = useMutation({
    mutationFn: api.setUsername,
    onSuccess: async ({ username }) => {
      queryClient.setQueryData(friendsQuery.queryKey, (friends) => friends && { ...friends, username });
      await queryClient.invalidateQueries({ queryKey: ["profile-card"] });
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save.reset();
    const parsed = usernameSchema.safeParse(new FormData(event.currentTarget).get("username"));
    setInvalid(parsed.error?.issues[0]?.message);
    if (parsed.success) save.mutate(parsed.data);
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-4">
      <FormField
        label="Username"
        name="username"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={USERNAME_MAX + 1}
        defaultValue={current}
        error={invalid ?? (save.isError ? errorMessage(save.error, "Couldn't save. Try again.") : undefined)}
        hint="Friends find you by this. Letters, numbers and _."
      />
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save"}
        </Button>
        <p role="status" className="text-sm text-muted-foreground">
          {save.isSuccess && "Saved"}
        </p>
      </div>
    </form>
  );
}
