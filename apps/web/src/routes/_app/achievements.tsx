import { createFileRoute } from "@tanstack/react-router";
import { AchievementsPage } from "@/features/rewards";

export const Route = createFileRoute("/_app/achievements")({ component: AchievementsPage });
