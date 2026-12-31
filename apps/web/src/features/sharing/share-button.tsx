import type { ChatTarget, GroupRef, ShareItem } from "@budlearn/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Check, Share2, Users } from "lucide-react";
import { type ReactNode, useState } from "react";
import { FixedWindow } from "@/components/fixed-window";
import { LoadError, Loading } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { friendsQuery, PersonRow } from "@/features/friends";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";

const COPY = "They get a copy of their own. Your results stay yours, and so do the documents it was made from.";

const kinds: Record<ShareItem["type"], { noun: string; explanation: string }> = {
  quiz: { noun: "quiz", explanation: COPY },
  deck: { noun: "deck", explanation: COPY },
  result: { noun: "result", explanation: "They see your score and get a copy of the quiz, so they can try to beat it." },
  answer: { noun: "answer", explanation: "They see your question and the answer, but not your documents or the rest of the chat." },
  achievement: { noun: "achievement", explanation: "It shows up in your chat with them." },
};

interface ShareButtonProps {
  item: ShareItem;
  className?: string;
  /** What the button says. Without it there is only an icon. */
  children?: ReactNode;
}

/** Opens a window to send something to friends and groups. */
export function ShareButton({ item, className, children }: ShareButtonProps) {
  const [open, setOpen] = useState(false);
  // A page can have many of these, so there is no window before it is needed. After that it stays, to fade out.
  const [wasOpened, setWasOpened] = useState(false);
  const { noun } = kinds[item.type];
  return (
    <>
      <Button
        variant={children ? "outline" : "ghost"}
        size={children ? "default" : item.type === "answer" || item.type === "achievement" ? "icon-sm" : "icon"}
        aria-haspopup="dialog"
        {...(!children && { "aria-label": `Share ${noun}`, title: "Share with friends" })}
        className={className}
        onClick={() => {
          setOpen(true);
          setWasOpened(true);
        }}
      >
        <Share2 aria-hidden />
        {children}
      </Button>
      {wasOpened && (
        <FixedWindow title={`Share this ${noun}`} open={open} onClose={() => setOpen(false)}>
          <Choices item={item} />
        </FixedWindow>
      )}
    </>
  );
}

function Choices({ item }: { item: ShareItem }) {
  const { data, isError, refetch } = useQuery(friendsQuery);
  // The same list as on the Messages page, which has every group.
  const { data: groups = [] } = useQuery({
    queryKey: ["messages"],
    queryFn: ({ signal }) => api.listDirectChats(signal),
    select: (chats) => chats.flatMap(({ group }) => group ?? []),
  });
  if (!data) {
    if (isError) return <LoadError message="Couldn't load your friends." onRetry={() => void refetch()} />;
    return <Loading label="Loading friends…" />;
  }
  if (data.friends.length + groups.length === 0) {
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
      <p className="mb-4 text-sm text-muted-foreground">{kinds[item.type].explanation}</p>
      <ul className="divide-y rounded-xl border">
        {groups.map((group) => (
          <GroupRow key={group.id} group={group}>
            <SendButton item={item} to={{ groupId: group.id }} name={`to ${group.name}`} />
          </GroupRow>
        ))}
        {data.friends.map((friend) => (
          <PersonRow key={friend.username} person={friend}>
            <SendButton item={item} to={{ username: friend.username }} name={`to ${friend.name}`} />
          </PersonRow>
        ))}
      </ul>
    </>
  );
}

const GroupRow = ({ group: { name }, children }: { group: GroupRef; children: ReactNode }) => (
  <li className="flex items-center gap-3 px-4 py-3">
    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted">
      <Users aria-hidden className="size-4" />
    </span>
    <span className="min-w-0 flex-1">
      <span className="block truncate text-sm font-medium">{name}</span>
      <span className="block text-xs text-muted-foreground">Study group</span>
    </span>
    {children}
  </li>
);

interface SendButtonProps {
  item: ShareItem;
  to: ChatTarget;
  /** Where it goes or what it is, whichever the list doesn't say. */
  name: string;
}

export function SendButton({ item, to, name }: SendButtonProps) {
  const queryClient = useQueryClient();
  const send = useMutation({
    mutationFn: () => api.share({ to, item }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["messages"] }),
  });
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
        aria-label={`${send.isSuccess ? "Sent" : "Send"} ${name}`}
        onClick={() => send.mutate()}
      >
        {send.isSuccess && <Check aria-hidden />}
        {send.isSuccess ? "Sent" : "Send"}
      </Button>
    </>
  );
}
