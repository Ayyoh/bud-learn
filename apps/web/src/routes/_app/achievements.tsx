import { createFileRoute } from "@tanstack/react-router";
import { AchievementsPage } from "@/features/rewards";
import { ShareButton } from "@/features/sharing";

export const Route = createFileRoute("/_app/achievements")({ component: Page });

function Page() {
  return <AchievementsPage share={(key) => <ShareButton item={{ type: "achievement", key }} />} />;
}
