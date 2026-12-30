import { createFileRoute } from "@tanstack/react-router";
import { FlashcardsPage } from "@/features/flashcards";
import { validateStudySearch } from "@/features/study";

export const Route = createFileRoute("/_app/flashcards/")({ validateSearch: validateStudySearch, component: Page });

function Page() {
  return <FlashcardsPage search={Route.useSearch()} />;
}
