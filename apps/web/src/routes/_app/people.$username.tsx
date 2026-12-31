import { createFileRoute } from "@tanstack/react-router";
import { PersonPage } from "@/features/profile";

export const Route = createFileRoute("/_app/people/$username")({ component: Page });

function Page() {
  const username = Route.useParams().username.toLowerCase();
  return <PersonPage key={username} username={username} />;
}
