import { createFileRoute } from "@tanstack/react-router";
import { DeckPage } from "@/features/flashcards";

export const Route = createFileRoute("/_app/flashcards/$id")({ component: Page });

function Page() {
  return <DeckPage id={Route.useParams().id} />;
}
