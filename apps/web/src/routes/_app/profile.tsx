import { type Audience, audienceSchema } from "@budlearn/contracts";
import { createFileRoute } from "@tanstack/react-router";
import { ProfilePage } from "@/features/profile";

export const Route = createFileRoute("/_app/profile")({
  validateSearch: (search: Record<string, unknown>): { as?: Audience | undefined } => ({
    /** Whose eyes to look at it through. */
    as: audienceSchema.safeParse(search.as).data,
  }),
  component: Page,
});

function Page() {
  return <ProfilePage viewer={Route.useSearch().as ?? "me"} />;
}
