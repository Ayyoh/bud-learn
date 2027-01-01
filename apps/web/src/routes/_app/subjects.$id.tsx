import { createFileRoute } from "@tanstack/react-router";
import { SubjectPage } from "@/features/subjects";

export const Route = createFileRoute("/_app/subjects/$id")({ component: Page });

function Page() {
  return <SubjectPage id={Route.useParams().id} />;
}
