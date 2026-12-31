import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Modal } from "@/components/modal";
import { LoadError, Loading } from "@/components/query-state";
import { personQuery, RelationActions } from "@/features/friends";
import { isNotFound } from "@/lib/errors";
import { PersonCard } from "./person-card";
import { hasDetails } from "./profile-view";

/** Someone's profile over the page the student is on, with what they can do about them at the bottom. */
export function PersonWindow({ username, onClose }: { username: string | null; onClose: () => void }) {
  // Still shown while the window fades out.
  const [shown, setShown] = useState(username);
  if (username && username !== shown) setShown(username);
  const {
    data: person,
    error,
    refetch,
  } = useQuery({ ...personQuery(shown ?? ""), enabled: username !== null, refetchOnMount: "always" });
  return (
    <Modal
      title="Profile"
      open={username !== null}
      onClose={onClose}
      size={person && hasDetails(person.card) ? "xl" : "md"}
      footer={person && shown && person.relation !== "self" && (
        <RelationActions key={shown} expanded person={{ username: shown, name: person.card.name }} relation={person.relation} />
      )}
    >
      {person ? (
        <PersonCard {...person} />
      ) : isNotFound(error) ? (
        <p className="py-16 text-center text-sm text-muted-foreground">This profile isn't available anymore.</p>
      ) : error ? (
        <LoadError message="Couldn't load this profile." onRetry={() => void refetch()} />
      ) : (
        <Loading label="Loading profile…" />
      )}
    </Modal>
  );
}
