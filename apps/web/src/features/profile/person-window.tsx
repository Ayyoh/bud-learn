import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Modal } from "@/components/modal";
import { LoadError, Loading } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { personQuery, RelationActions } from "@/features/friends";
import { isNotFound } from "@/lib/errors";
import { PersonCard } from "./person-card";
import { hasDetails } from "./profile-view";

/**
 * Someone's profile over the page the student is on, with what they can do about them at the bottom. Friends they battled open
 * in the same window, with a way back.
 */
export function PersonWindow({ username: asked, onClose }: { username: string | null; onClose: () => void }) {
  const [first, setFirst] = useState(asked);
  /** Those opened from the profile before them, the latest last. */
  const [trail, setTrail] = useState<string[]>([]);
  if (asked !== first) {
    setFirst(asked);
    if (asked) setTrail([]);
  }
  const username = asked && (trail.at(-1) ?? asked);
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
        <RelationActions key={shown} expanded canAsk={person.canAsk} person={{ username: shown, name: person.card.name }} relation={person.relation} />
      )}
    >
      {trail.length > 0 && (
        <Button variant="ghost" size="sm" className="mb-3 -ml-2 text-muted-foreground" onClick={() => setTrail(trail.slice(0, -1))}>
          <ArrowLeft aria-hidden />
          Back
        </Button>
      )}
      {person ? (
        <PersonCard key={shown} {...person} onOpen={(next) => setTrail([...trail, next])} />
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
