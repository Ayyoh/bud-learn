import type { Visit } from "@budlearn/contracts";
import { ProfileView } from "./profile-view";

/** Someone else's profile, and a hint when being friends may show more of it. */
export function PersonCard({ relation, card }: Visit) {
  const isClose = relation === "friends" || relation === "self";
  const isPartial = [card.streak, card.achievements, card.subjects, card.results].includes(null);
  return (
    <>
      <ProfileView card={card} own={false} />
      {!isClose && isPartial && (
        <p className="mt-5 text-center text-sm text-muted-foreground">{card.name} may show more to friends.</p>
      )}
    </>
  );
}
