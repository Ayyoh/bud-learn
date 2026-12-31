import type { Relation } from "@budlearn/contracts";
import { Ban, Ellipsis, Flag, MessageSquare, Share2, Swords, UserMinus, UserPlus } from "lucide-react";
import { useContext, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { ChallengeContext } from "./challenge-context";
import { MessageContext, ReportContext, SendSetContext } from "./friend-contexts";
import { useFriendChange } from "./queries";

interface RelationActionsProps {
  person: { username: string; name: string };
  relation: Relation;
  /** Whether a request can be sent to them now. */
  canAsk?: boolean;
  /** Shows everything as buttons, where there is room, instead of keeping some in a menu. */
  expanded?: boolean;
}

/** What the student can do with someone, given what they are to each other. */
export function RelationActions({ person: { username, name }, relation, canAsk = true, expanded = false }: RelationActionsProps) {
  const challenge = useContext(ChallengeContext);
  const message = useContext(MessageContext);
  const sendSet = useContext(SendSetContext);
  const report = useContext(ReportContext);
  const add = useFriendChange(api.addFriend);
  const remove = useFriendChange(api.removeFriend);
  const block = useFriendChange(api.blockPerson);
  const unblock = useFriendChange(api.unblockPerson);
  const [asking, setAsking] = useState<"remove" | "block" | null>(null);
  if (relation === "self") return null;

  const changes = [add, remove, block, unblock];
  const isBusy = changes.some(({ isPending }) => isPending);
  const failed = changes.find(({ isError }) => isError);
  const run = (change: typeof add) => {
    for (const { reset } of changes) reset();
    change.mutate(username);
  };
  return (
    <>
      {expanded && relation !== "blocked" && (
        <>
          <Button size="sm" variant="outline" aria-haspopup="dialog" onClick={() => report({ username, name })}>
            <Flag aria-hidden />
            Report
          </Button>
          <Button size="sm" variant="outline" disabled={isBusy} onClick={() => setAsking("block")}>
            <Ban aria-hidden />
            Block
          </Button>
          {relation === "friends" && (
            <Button size="sm" variant="outline" disabled={isBusy} onClick={() => setAsking("remove")}>
              <UserMinus aria-hidden />
              Remove friend
            </Button>
          )}
          {relation === "friends" && (
            <Button size="sm" variant="outline" aria-haspopup="dialog" onClick={() => sendSet({ to: { username }, name })}>
              <Share2 aria-hidden />
              Share
            </Button>
          )}
        </>
      )}
      {relation === "none" && !canAsk && (
        <p className="text-sm text-muted-foreground">You can't send them a friend request right now.</p>
      )}
      {relation === "none" && canAsk && (
        <Button size="sm" disabled={isBusy} onClick={() => run(add)}>
          <UserPlus aria-hidden />
          Add friend
        </Button>
      )}
      {relation === "received" && (
        <>
          <Button size="sm" disabled={isBusy} aria-label={`Accept ${name}`} onClick={() => run(add)}>
            Accept
          </Button>
          <Button size="sm" variant="outline" disabled={isBusy} aria-label={`Decline ${name}`} onClick={() => run(remove)}>
            Decline
          </Button>
        </>
      )}
      {relation === "sent" && (
        <Button size="sm" variant="outline" disabled={isBusy} aria-label={`Cancel the request to ${name}`} onClick={() => run(remove)}>
          Cancel request
        </Button>
      )}
      {relation === "friends" && (
        <Button
          size={expanded ? "sm" : "icon-sm"}
          variant="outline"
          aria-haspopup="dialog"
          aria-label={`Message ${name}`}
          title="Message"
          onClick={() => message(username)}
        >
          <MessageSquare aria-hidden />
          {expanded && "Message"}
        </Button>
      )}
      {relation === "friends" && (
        <Button size="sm" variant="outline" aria-haspopup="dialog" aria-label={`Battle ${name}`} onClick={() => challenge(username)}>
          <Swords aria-hidden />
          Battle
        </Button>
      )}
      {expanded && relation === "blocked" && (
        <Button size="sm" variant="outline" aria-haspopup="dialog" onClick={() => report({ username, name })}>
          <Flag aria-hidden />
          Report
        </Button>
      )}
      {relation === "blocked" ? (
        <Button size="sm" variant="outline" disabled={isBusy} aria-label={`Unblock ${name}`} onClick={() => run(unblock)}>
          Unblock
        </Button>
      ) : expanded ? null : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon-sm" variant="ghost" disabled={isBusy} aria-label={`More for ${name}`}>
              <Ellipsis aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-44">
            {relation === "friends" && (
              <DropdownMenuItem onSelect={() => sendSet({ to: { username }, name })}>
                <Share2 aria-hidden />
                Share a quiz or deck
              </DropdownMenuItem>
            )}
            {relation === "friends" && (
              <DropdownMenuItem onSelect={() => setAsking("remove")}>
                <UserMinus aria-hidden />
                Remove friend
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => setAsking("block")}>
              <Ban aria-hidden />
              Block
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => report({ username, name })}>
              <Flag aria-hidden />
              Report
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {failed && (
        <p role="alert" className="basis-full text-sm text-destructive">
          {errorMessage(failed.error, "That didn't work. Try again.")}
        </p>
      )}
      <AlertDialog open={asking !== null} onOpenChange={(open) => !open && setAsking(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{asking === "block" ? `Block ${name}?` : `Remove ${name} as a friend?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {asking === "block"
                ? "They can't find you, send you anything or be matched with you in battles. If you are friends, that ends. They aren't told."
                : "You both lose what only friends can see and do. They aren't told, and you can add each other again."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => run(asking === "block" ? block : remove)}>
              {asking === "block" ? "Block" : "Remove"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
