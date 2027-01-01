import type { BattleSubject } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "@tanstack/react-router";
import { Swords } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Modal } from "@/components/modal";
import { LoadError, Loading } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { ChallengeContext, personQuery } from "@/features/friends";
import { isNotFound } from "@/lib/errors";
import { FaceOff, Fighter } from "./fighter";
import { battlesQuery } from "./queries";
import { SubjectChoices } from "./subject-choices";
import { useMe } from "./use-me";
import { Waiting } from "./waiting";

interface Asked {
  username: string;
  subject?: BattleSubject | undefined;
}

/** Lets the pages inside challenge a friend, in a window over the page the student is on. */
export function ChallengeProvider({ children }: { children: ReactNode }) {
  const pathname = useLocation({ select: (location) => location.pathname });
  const [asked, setAsked] = useState<Asked | null>(null);
  const [challenge] = useState(() => (username: string, subject?: BattleSubject) => setAsked({ username, subject }));
  const [page, setPage] = useState(pathname);
  // The battle that comes of it is a page of its own, and coming back from there shouldn't open this again.
  if (page !== pathname) {
    setPage(pathname);
    setAsked(null);
  }
  // Still shown while the window fades out.
  const [shown, setShown] = useState(asked);
  if (asked && asked !== shown) setShown(asked);
  return (
    <ChallengeContext value={challenge}>
      {children}
      {/* Closing it takes the challenge back. */}
      <Modal title="Challenge" size="lg" sticky open={asked !== null} onClose={() => setAsked(null)}>
        {shown && <Challenge {...shown} />}
      </Modal>
    </ChallengeContext>
  );
}

function Challenge({ username, subject: chosen }: Asked) {
  const battles = useQuery({ ...battlesQuery, refetchOnMount: "always" });
  const me = useMe(battles.data?.record.mmr ?? null);
  const [subject, setSubject] = useState<BattleSubject>(chosen ?? "math");
  const [isWaiting, setWaiting] = useState(chosen !== undefined);
  const { data: person, error, refetch } = useQuery({ ...personQuery(username), refetchOnMount: "always" });
  if (!person || !battles.data) {
    if (isNotFound(error)) return <Note>Nobody has this username anymore.</Note>;
    if (error || battles.error) {
      return <LoadError message="Couldn't load this battle." onRetry={() => void Promise.all([refetch(), battles.refetch()])} />;
    }
    return <Loading label="Loading…" />;
  }
  const { relation, card } = person;
  // Their numbers, so what they lost is what the student won.
  const record = card.rivals?.find(({ isMe }) => isMe);
  // They may have ended the friendship since the page was loaded.
  if (relation !== "friends") return <Note>You can only challenge friends.</Note>;
  if (battles.data.activeId && !isWaiting) {
    return (
      <div className="py-8 text-center">
        <p className="mb-4 text-sm text-muted-foreground">Your last battle is still going on. Finish it first.</p>
        <Button asChild>
          <Link to="/battles/$id" params={{ id: battles.data.activeId }}>
            Go back to it
          </Link>
        </Button>
      </div>
    );
  }
  return (
    <>
      <FaceOff
        me={<Fighter player={me} isMe />}
        opponent={<Fighter player={{ name: card.name, look: card.look, pictures: card.pictures, mmr: card.battles?.mmr ?? null }} />}
      />
      {record && (
        <p className="mt-4 text-center text-sm text-muted-foreground">
          So far: you won {record.losses}, {card.name} won {record.wins}
        </p>
      )}
      {isWaiting ? (
        <Waiting subject={subject} friend={{ username, name: card.name }} onStop={() => setWaiting(false)} />
      ) : (
        <>
          <div className="mt-5">
            <SubjectChoices name="challenge-subject" subject={subject} onChange={setSubject} />
          </div>
          <Button size="lg" className="mt-5 w-full" aria-label={`Challenge ${card.name}`} onClick={() => setWaiting(true)}>
            <Swords aria-hidden />
            Challenge
          </Button>
        </>
      )}
    </>
  );
}

const Note = ({ children }: { children: string }) => <p className="py-10 text-center text-sm text-muted-foreground">{children}</p>;
