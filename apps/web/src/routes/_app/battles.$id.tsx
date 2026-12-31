import { createFileRoute } from "@tanstack/react-router";
import { BattlePage } from "@/features/battles";

export const Route = createFileRoute("/_app/battles/$id")({ component: Page });

function Page() {
  return <BattlePage id={Route.useParams().id} />;
}
