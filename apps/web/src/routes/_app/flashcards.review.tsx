import { idSchema } from "@budlearn/contracts";
import { createFileRoute } from "@tanstack/react-router";
import { ReviewPage } from "@/features/flashcards";

export const Route = createFileRoute("/_app/flashcards/review")({
  validateSearch: (search: Record<string, unknown>): { deck?: string | undefined } => ({
    deck: idSchema.safeParse(search.deck).data,
  }),
  component: Page,
});

function Page() {
  return <ReviewPage deck={Route.useSearch().deck} />;
}
