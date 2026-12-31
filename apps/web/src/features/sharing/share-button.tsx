import type { SetKind } from "@budlearn/contracts";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Check, Share2 } from "lucide-react";
import { useState } from "react";
import { FixedWindow } from "@/components/fixed-window";
import { LoadError, Loading } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { friendsQuery, PersonRow } from "@/features/friends";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";

const nouns: Record<SetKind, string> = { quiz: "quiz", deck: "deck" };

/** Opens a window to send a quiz or deck to friends. */
export function ShareButton({ kind, setId }: { kind: SetKind; setId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="icon" aria-label={`Share ${nouns[kind]}`} title="Share with friends" onClick={() => setOpen(true)}>
        <Share2 aria-hidden />
      </Button>
      <FixedWindow title={`Share this ${nouns[kind]}`} open={open} onClose={() => setOpen(false)}>
        <Choices kind={kind} setId={setId} />
      </FixedWindow>
    </>
  );
}

function Choices({ kind, setId }: { kind: SetKind; setId: string }) {
  const { data, isError, refetch } = useQuery(friendsQuery);
  if (!data) {
    if (isError) return <LoadError message="Couldn't load your friends." onRetry={() => void refetch()} />;
    return <Loading label="Loading friends…" />;
  }
  if (data.friends.length === 0) {
    return (
      <div className="py-6 text-center">
        <p className="text-sm text-muted-foreground">You need a friend to share this with.</p>
        <Button asChild className="mt-4">
          <Link to="/friends">Add a friend</Link>
        </Button>
      </div>
    );
  }
  return (
    <>
      <p className="mb-4 text-sm text-muted-foreground">
        They get a copy of their own. Your results stay yours, and so do the documents it was made from.
      </p>
      <ul className="divide-y rounded-xl border">
        {data.friends.map((friend) => (
          <PersonRow key={friend.username} person={friend}>
            <SendButton kind={kind} setId={setId} {...friend} />
          </PersonRow>
        ))}
      </ul>
    </>
  );
}

function SendButton({ kind, setId, username, name }: { kind: SetKind; setId: string; username: string; name: string }) {
  const send = useMutation({ mutationFn: () => api.shareSet({ kind, setId, username }) });
  return (
    <>
      {send.isError && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(send.error, "Couldn't send it.")}
        </p>
      )}
      <Button
        size="sm"
        variant={send.isSuccess ? "ghost" : "outline"}
        disabled={send.isPending || send.isSuccess}
        aria-label={send.isSuccess ? `Sent to ${name}` : `Send to ${name}`}
        onClick={() => send.mutate()}
      >
        {send.isSuccess && <Check aria-hidden />}
        {send.isSuccess ? "Sent" : "Send"}
      </Button>
    </>
  );
}
