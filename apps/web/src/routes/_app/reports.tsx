import { createFileRoute } from "@tanstack/react-router";
import { PersonWindow } from "@/features/profile";
import { ReportsPage } from "@/features/reports";

export const Route = createFileRoute("/_app/reports")({ component: Page });

function Page() {
  return <ReportsPage profile={(username, onClose) => <PersonWindow username={username} onClose={onClose} />} />;
}
