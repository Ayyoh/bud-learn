import { type Group, GROUP_MEMBERS_MAX, GROUP_NAME_MAX } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { LogOut, UserPlus, X } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Modal } from "@/components/modal";
import { LoadError, Loading } from "@/components/query-state";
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
import { Input } from "@/components/ui/input";
import { friendsQuery, PersonRow } from "@/features/friends";
import { RankingList } from "@/features/profile";
import { api } from "@/lib/api";
import { errorMessage, isNotFound } from "@/lib/errors";
import { FriendChoices } from "./friend-choices";
import { GroupGoal } from "./goal";
import { groupQuery, groupRankingQuery, useGroupChange } from "./queries";

interface GroupWindowProps {
  id: string;
  open: boolean;
  onClose: () => void;
  onLeft: () => void;
  onOpenPerson: (username: string) => void;
  /** The quizzes and decks sent to the group, which another feature shows. */
  sets: ReactNode;
}

/** Everything about a study group besides its chat: the goal, the ranking, what was shared and who is in it. */
export function GroupWindow({ id, open, onClose, onLeft, onOpenPerson, sets }: GroupWindowProps) {
  const { data: group, error, refetch } = useQuery({ ...groupQuery(id), enabled: open });
  return (
    <Modal title={group?.name ?? "Study group"} size="lg" open={open} onClose={onClose}>
      {group ? (
        <div className="space-y-8">
          {group.isOwner && <Rename key={group.name} group={group} />}
          <GroupGoal id={id} isOwner={group.isOwner} />
          <Ranking id={id} onOpenPerson={onOpenPerson} />
          <section>
            <h3 className="mb-3 font-medium">Shared quizzes and decks</h3>
            {sets}
          </section>
          <Members group={group} onLeft={onLeft} onOpenPerson={onOpenPerson} />
        </div>
      ) : isNotFound(error) ? (
        <p className="py-16 text-center text-sm text-muted-foreground">{errorMessage(error, "")}</p>
      ) : error ? (
        <LoadError message="Couldn't load this group." onRetry={() => void refetch()} />
      ) : (
        <Loading label="Loading group…" />
      )}
    </Modal>
  );
}

const Problem = ({ error, children }: { error: unknown; children: string }) =>
  error ? (
    <p role="alert" className="mt-2 text-sm text-destructive">
      {errorMessage(error, children)}
    </p>
  ) : null;

function Rename({ group: { id, name } }: { group: Group }) {
  const [typed, setTyped] = useState(name);
  const rename = useGroupChange((next: string) => api.renameGroup(id, next));
  const next = typed.trim();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        rename.mutate(next);
      }}
    >
      <div className="flex gap-2">
        <Input aria-label="Group name" maxLength={GROUP_NAME_MAX} value={typed} onChange={(event) => setTyped(event.target.value)} />
        <Button type="submit" variant="outline" disabled={!next || next === name || rename.isPending}>
          Rename
        </Button>
      </div>
      <Problem error={rename.error}>Couldn't rename it. Try again.</Problem>
    </form>
  );
}

function Ranking({ id, onOpenPerson }: { id: string; onOpenPerson: (username: string) => void }) {
  // Counted again on every visit, because everyone keeps earning.
  const { data: people, isError, refetch } = useQuery({ ...groupRankingQuery(id), refetchOnMount: "always" });
  return (
    <section>
      <h3 className="font-medium">This week</h3>
      <p className="mt-1 mb-3 text-sm text-muted-foreground">Who earned the most XP. Members who hide their XP or activity from you aren't in it.</p>
      {people ? (
        <RankingList people={people} onOpen={onOpenPerson} />
      ) : isError ? (
        <LoadError message="Couldn't load the ranking." onRetry={() => void refetch()} />
      ) : (
        <Loading label="Loading ranking…" />
      )}
    </section>
  );
}

function Members({ group: { id, name, isOwner, members }, onLeft, onOpenPerson }: { group: Group; onLeft: () => void; onOpenPerson: (username: string) => void }) {
  const [asking, setAsking] = useState<Group["members"][number] | null>(null);
  const [adding, setAdding] = useState(false);
  const me = members.find(({ isMe }) => isMe);
  const leave = useGroupChange((username: string) => api.removeFromGroup(id, username), onLeft);
  const remove = useGroupChange((username: string) => api.removeFromGroup(id, username));
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium">
          Members <span className="text-muted-foreground tabular-nums">{members.length}</span>
        </h3>
        <div className="flex gap-2">
          {members.length < GROUP_MEMBERS_MAX && (
            <Button size="sm" variant="outline" aria-expanded={adding} onClick={() => setAdding(!adding)}>
              <UserPlus aria-hidden />
              Add friends
            </Button>
          )}
          {me && (
            <Button size="sm" variant="outline" disabled={leave.isPending} onClick={() => setAsking(me)}>
              <LogOut aria-hidden />
              Leave
            </Button>
          )}
        </div>
      </div>
      {adding && <AddFriends id={id} members={members} onDone={() => setAdding(false)} />}
      <ul className="divide-y rounded-xl border bg-card">
        {members.map((member) => (
          <PersonRow
            key={member.username}
            person={member}
            detail={`@${member.username}${member.isOwner ? " · Looks after the group" : ""}`}
            onOpen={() => onOpenPerson(member.username)}
          >
            {isOwner && !member.isMe && (
              <Button size="icon-sm" variant="ghost" aria-label={`Remove ${member.name}`} title="Remove" disabled={remove.isPending} onClick={() => setAsking(member)}>
                <X aria-hidden />
              </Button>
            )}
          </PersonRow>
        ))}
      </ul>
      <Problem error={leave.error ?? remove.error}>That didn't work. Try again.</Problem>
      <AlertDialog open={asking !== null} onOpenChange={(open) => !open && setAsking(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{asking?.isMe ? `Leave ${name}?` : `Remove ${asking?.name ?? ""} from the group?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {asking?.isMe
                ? members.length === 1
                  ? "You are the last one in it, so the group and its messages will be deleted."
                  : "You won't see its messages anymore. Someone in the group can add you again."
                : "They won't see its messages anymore. You can add them again."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => asking && (asking.isMe ? leave : remove).mutate(asking.username)}>{asking?.isMe ? "Leave" : "Remove"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function AddFriends({ id, members, onDone }: { id: string; members: Group["members"]; onDone: () => void }) {
  const { data } = useQuery(friendsQuery);
  const [usernames, setUsernames] = useState<string[]>([]);
  const add = useGroupChange((chosen: string[]) => api.addToGroup(id, chosen), onDone);
  if (!data) return <Loading label="Loading friends…" />;
  const present = new Set(members.map(({ username }) => username));
  const others = data.friends.filter(({ username }) => !present.has(username));
  if (others.length === 0) return <p className="mb-4 text-sm text-muted-foreground">All your friends are in it already.</p>;
  return (
    <div className="mb-5 rounded-xl border p-4">
      <FriendChoices friends={others} selected={usernames} onChange={setUsernames} max={GROUP_MEMBERS_MAX - members.length} />
      <Problem error={add.error}>Couldn't add them. Try again.</Problem>
      <Button size="sm" className="mt-3" disabled={usernames.length === 0 || add.isPending} onClick={() => add.mutate(usernames)}>
        {add.isPending ? "Adding…" : "Add to group"}
      </Button>
    </div>
  );
}
