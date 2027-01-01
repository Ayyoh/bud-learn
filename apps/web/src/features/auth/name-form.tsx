import { displayNameSchema } from "@budlearn/contracts";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { authClient } from "./auth-client";
import { currentUserQuery } from "./current-user";

/** Changes the student's name. Their email can only be read. */
export function NameForm() {
  const { data: user } = useSuspenseQuery(currentUserQuery);
  const queryClient = useQueryClient();
  const [invalid, setInvalid] = useState<string>();
  const save = useMutation({
    mutationFn: async (name: string) => {
      const { error } = await authClient.updateUser({ name });
      if (error) throw new Error("Update failed");
      await queryClient.invalidateQueries({ queryKey: currentUserQuery.queryKey });
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save.reset();
    const parsed = displayNameSchema.safeParse(new FormData(event.currentTarget).get("name"));
    setInvalid(parsed.error?.issues[0]?.message);
    if (parsed.success) save.mutate(parsed.data);
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-4">
      <FormField label="Name" name="name" autoComplete="name" defaultValue={user?.name} error={invalid} />
      <FormField label="Email" name="email" type="email" value={user?.email ?? ""} readOnly />
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save"}
        </Button>
        <p role="status" className="text-sm text-muted-foreground">
          {save.isSuccess && "Saved"}
          {save.isError && <span className="text-destructive">Couldn't save. Try again.</span>}
        </p>
      </div>
    </form>
  );
}
