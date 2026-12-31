import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, Link, Outlet, useRouter } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Bud } from "@/features/look";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: Outlet,
  notFoundComponent: NotFound,
  errorComponent: LoadFailed,
});

function NotFound() {
  return (
    <Message title="Page not found" description="This page doesn't exist or has moved.">
      <Button asChild>
        <Link to="/">Go home</Link>
      </Button>
    </Message>
  );
}

function LoadFailed() {
  const router = useRouter();
  return (
    <Message title="BudLearn isn't responding" description="Check your connection, then try again.">
      <Button onClick={() => void router.invalidate()}>Try again</Button>
    </Message>
  );
}

function Message({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <Bud level={1} mood="sleepy" className="mx-auto mb-4 h-24" />
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-2 mb-6 text-muted-foreground">{description}</p>
        {children}
      </div>
    </main>
  );
}
