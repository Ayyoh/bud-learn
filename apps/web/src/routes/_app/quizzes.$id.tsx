import { createFileRoute } from "@tanstack/react-router";
import { QuizPage } from "@/features/quizzes";

export const Route = createFileRoute("/_app/quizzes/$id")({ component: Page });

function Page() {
  return <QuizPage id={Route.useParams().id} />;
}
