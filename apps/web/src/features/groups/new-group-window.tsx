import { GROUP_MEMBERS_MAX, GROUP_NAME_MAX } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { FormField } from "@/components/form-field";
import { Modal } from "@/components/modal";
import { LoadError, Loading } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { friendsQuery } from "@/features/friends";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { FriendChoices } from "./friend-choices";
import { useGroupChange } from "./queries";

interface NewGroupWindowProps {
  open: boolean;
  onClose: () => void;
  onMade: (id: string) => void;
}

/** Makes a study group of friends. */
export const NewGroupWindow = ({ open, onClose, onMade }: NewGroupWindowProps) => (
  <Modal title="New study group" open={open} onClose={onClose}>
    <NewGroup onClose={onClose} onMade={onMade} />
  </Modal>
);

function NewGroup({ onClose, onMade }: Omit<NewGroupWindowProps, "open">) {
  const { data, isError, refetch } = useQuery(friendsQuery);
  const [name, setName] = useState("");
  const [usernames, setUsernames] = useState<string[]>([]);
  const make = useGroupChange(api.createGroup, ({ id }) => onMade(id));
  if (!data) {
    if (isError) return <LoadError message="Couldn't load your friends." onRetry={() => void refetch()} />;
    return <Loading label="Loading friends…" />;
  }
  if (data.friends.length === 0) {
    return (
      <div className="py-8 text-center">
        <p className="mb-4 text-sm text-muted-foreground">A group is made of friends, and you have none here yet.</p>
        <Button asChild variant="outline" size="sm">
          <Link to="/friends" onClick={onClose}>
            Find friends
          </Link>
        </Button>
      </div>
    );
  }
  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        make.mutate({ name, usernames });
      }}
    >
      <p className="text-sm text-muted-foreground">One chat for everyone, with the quizzes and decks you share and a weekly ranking.</p>
      <FormField label="Name" placeholder="Biology finals" autoComplete="off" maxLength={GROUP_NAME_MAX} value={name} onChange={(event) => setName(event.target.value)} />
      <FriendChoices friends={data.friends} selected={usernames} onChange={setUsernames} max={GROUP_MEMBERS_MAX - 1} />
      {make.isError && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(make.error, "Couldn't make the group. Try again.")}
        </p>
      )}
      <Button type="submit" disabled={!name.trim() || usernames.length === 0 || make.isPending}>
        {make.isPending ? "Making it…" : "Make group"}
      </Button>
    </form>
  );
}
