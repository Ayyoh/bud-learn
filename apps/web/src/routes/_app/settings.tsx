import { displayNameSchema } from "@budlearn/contracts";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { authClient } from "@/features/auth/auth-client";
import { currentUserQuery } from "@/features/auth/current-user";
import { SignOut } from "@/features/auth/sign-out";
import { LearningForm } from "@/features/profile/learning-form";
import { ThemePicker } from "@/features/theme/theme-picker";

export const Route = createFileRoute("/_app/settings")({ component: SettingsPage });

function SettingsPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
      <section className="mt-10 max-w-md">
        <h2 className="mb-4 font-medium">Profile</h2>
        <ProfileForm />
      </section>
      <section className="mt-12 max-w-md">
        <h2 className="mb-4 font-medium">How you learn</h2>
        <LearningForm />
      </section>
      <section className="mt-12 max-w-md">
        <h2 className="mb-4 font-medium">Theme</h2>
        <ThemePicker />
      </section>
      <section className="mt-12 max-w-md border-t pt-8">
        <h2 className="mb-4 font-medium">Sign out</h2>
        <SignOut />
      </section>
    </>
  );
}

function ProfileForm() {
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
