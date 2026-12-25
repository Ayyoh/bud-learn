import { useMutation, useQuery } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { accountsQuery, signOut, signOutOfAll } from "./accounts";

export function SignOut() {
  const { data: accounts = [] } = useQuery(accountsQuery);
  const leave = useMutation({ mutationFn: (all: boolean) => (all ? signOutOfAll() : signOut()) });
  const several = accounts.length > 1;
  const busy = leave.isPending || leave.isSuccess;
  return (
    <>
      {several && (
        <p className="mb-4 text-sm text-muted-foreground">Signing out of this account keeps your other accounts signed in.</p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={busy} onClick={() => leave.mutate(false)}>
          <LogOut aria-hidden />
          Sign out
        </Button>
        {several && (
          <Button variant="ghost" disabled={busy} onClick={() => leave.mutate(true)}>
            Sign out of all accounts
          </Button>
        )}
      </div>
      {leave.isError && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          Couldn't sign out. Try again.
        </p>
      )}
    </>
  );
}
