import { createFileRoute } from "@tanstack/react-router";
import { ResultsPage } from "@/features/quizzes";

export const Route = createFileRoute("/_app/quizzes/results/$id")({ component: Page });

function Page() {
  return <ResultsPage id={Route.useParams().id} />;
}
