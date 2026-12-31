import { USERNAME_MAX, usernameSchema } from "@budlearn/contracts";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { currentUserQuery } from "@/features/auth";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { friendsQuery } from "./queries";

/** A username made from a name, such as ana_reyes, when that gives a valid one. */
export function suggestUsername(name: string): string {
  const plain = name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^[_0-9]+/, "")
    .slice(0, USERNAME_MAX)
    .replace(/_+$/, "");
  return usernameSchema.safeParse(plain).success ? plain : "";
}

/** Chooses or changes the student's username. `current` is null until they have one. */
export function UsernameForm({ current }: { current: string | null }) {
  const { data: user } = useSuspenseQuery(currentUserQuery);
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
        defaultValue={current ?? suggestUsername(user?.name ?? "")}
        error={invalid ?? (save.isError ? errorMessage(save.error, "Couldn't save. Try again.") : undefined)}
        hint="Friends find you by this. Letters, numbers and _."
      />
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? "Saving…" : current ? "Save" : "Use this username"}
        </Button>
        <p role="status" className="text-sm text-muted-foreground">
          {save.isSuccess && "Saved"}
        </p>
      </div>
    </form>
  );
}
