import { createFileRoute, Link, Outlet, redirect } from "@tanstack/react-router";
import { Logo } from "@/components/logo";
import { currentUserQuery } from "@/features/auth";
import { safeRedirectPath } from "@/lib/redirect";

export const Route = createFileRoute("/_guest")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string | undefined; add?: true | undefined } => ({
    redirect: safeRedirectPath(search.redirect),
    /** Signs in to one more account while the current one stays signed in. */
    add: search.add === true || undefined,
  }),
  beforeLoad: async ({ context, search }) => {
    const user = await context.queryClient.ensureQueryData(currentUserQuery);
    if (user && !search.add) throw redirect({ href: search.redirect ?? "/" });
  },
  component: GuestLayout,
});

function GuestLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="p-6">
        <Link to="/" aria-label="BudLearn home" className="inline-block rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <Logo />
        </Link>
      </header>
      <main className="flex flex-1 items-center justify-center px-6 pb-24">
        <Outlet />
      </main>
    </div>
  );
}
