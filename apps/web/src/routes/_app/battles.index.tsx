import { createFileRoute } from "@tanstack/react-router";
import { BattlesPage } from "@/features/battles";

export const Route = createFileRoute("/_app/battles/")({
  validateSearch: (search: Record<string, unknown>): { code?: string | undefined } => ({
    /** From a friend's link. One made only of digits arrives as a number. */
    code: typeof search.code === "string" || typeof search.code === "number" ? String(search.code) : undefined,
  }),
  component: Page,
});

function Page() {
  return <BattlesPage code={Route.useSearch().code} />;
}
