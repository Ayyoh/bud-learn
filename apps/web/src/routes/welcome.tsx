import { createFileRoute, redirect } from "@tanstack/react-router";
import { currentUserQuery } from "@/features/auth";
import { LandingPage } from "@/features/landing";

export const Route = createFileRoute("/welcome")({
  beforeLoad: async ({ context }) => {
    if (await context.queryClient.ensureQueryData(currentUserQuery)) throw redirect({ to: "/", replace: true });
  },
  component: LandingPage,
});
