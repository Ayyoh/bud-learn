import { USERNAME_MAX, usernameSchema } from "@budlearn/contracts";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { useFriendChange } from "./queries";

/** Sends a request to someone whose username the student knows. There is no list of everyone to search in. */
export function AddFriendForm() {
  const [invalid, setInvalid] = useState<string | null>(null);
  const add = useFriendChange(api.addFriend);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    add.reset();
    const parsed = usernameSchema.safeParse(new FormData(form).get("friend"));
    setInvalid(parsed.success ? null : (parsed.error.issues[0]?.message ?? "Check the username."));
    if (parsed.success) add.mutate(parsed.data, { onSuccess: () => form.reset() });
  }
  const error = invalid ?? (add.isError && errorMessage(add.error, "Couldn't send it. Check your connection and try again."));

  return (
    <form noValidate onSubmit={handleSubmit}>
      <Label htmlFor="add-friend">Add a friend</Label>
      <div className="mt-2 flex max-w-sm gap-2">
        <Input
          id="add-friend"
          name="friend"
          placeholder="Their username"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={USERNAME_MAX + 1}
          aria-invalid={Boolean(error)}
          aria-describedby="add-friend-message"
        />
        <Button type="submit" disabled={add.isPending}>
          {add.isPending ? "Sending…" : "Add"}
        </Button>
      </div>
      <p id="add-friend-message" role="status" className="mt-2 text-sm text-muted-foreground empty:hidden">
        {error ? <span className="text-destructive">{error}</span> : add.isSuccess && `Sent to @${add.variables}.`}
      </p>
    </form>
  );
}
