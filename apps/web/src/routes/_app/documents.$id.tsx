import { createFileRoute } from "@tanstack/react-router";
import { DocumentPage } from "@/features/documents";

export const Route = createFileRoute("/_app/documents/$id")({ component: Page });

function Page() {
  return <DocumentPage id={Route.useParams().id} />;
}
