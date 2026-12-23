import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { Logo } from "@/components/logo";
import { currentUserQuery } from "@/features/auth/current-user";
import { safeRedirectPath } from "@/lib/redirect";

export const Route = createFileRoute("/_guest")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string | undefined } => ({
    redirect: safeRedirectPath(search.redirect),
  }),
  beforeLoad: async ({ context, search }) => {
    const user = await context.queryClient.ensureQueryData(currentUserQuery);
    if (user) throw redirect({ href: search.redirect ?? "/" });
  },
  component: GuestLayout,
});

function GuestLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="p-6">
        <Logo />
      </header>
      <main className="flex flex-1 items-center justify-center px-6 pb-24">
        <Outlet />
      </main>
    </div>
  );
}
