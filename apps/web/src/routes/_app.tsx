import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Navigate, Outlet, redirect } from "@tanstack/react-router";
import { AppShell } from "@/app/app-shell";
import { currentUserQuery } from "@/features/auth";
import { validateWindowSearch } from "@/lib/windows";

export const Route = createFileRoute("/_app")({
  validateSearch: validateWindowSearch,
  beforeLoad: async ({ context, location }) => {
    const user = await context.queryClient.ensureQueryData(currentUserQuery);
    if (user) return;
    // Visitors get to know BudLearn first. The address stays the plain one, which is what people share.
    if (location.pathname === "/") throw redirect({ to: "/welcome", mask: { to: "/" }, replace: true });
    throw redirect({ to: "/sign-in", search: { redirect: location.href } });
  },
  component: AppLayout,
});

function AppLayout() {
  const { data: user } = useSuspenseQuery(currentUserQuery);
  // The session can end while the page is open, for example after signing out in another tab.
  if (!user) return <Navigate to="/sign-in" />;
  return (
    <AppShell user={user}>
      <Outlet />
    </AppShell>
  );
}
