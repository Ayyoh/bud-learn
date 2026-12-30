import { createFileRoute } from "@tanstack/react-router";
import { QuizzesPage } from "@/features/quizzes";
import { validateStudySearch } from "@/features/study";

export const Route = createFileRoute("/_app/quizzes/")({ validateSearch: validateStudySearch, component: Page });

function Page() {
  return <QuizzesPage search={Route.useSearch()} />;
}
