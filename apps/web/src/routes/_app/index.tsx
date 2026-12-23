import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { BookOpen } from "lucide-react";
import { currentUserQuery } from "@/features/auth/current-user";

export const Route = createFileRoute("/_app/")({ component: Home });

function Home() {
  const { data: user } = useSuspenseQuery(currentUserQuery);
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight wrap-anywhere">Hi, {user?.name}</h1>
      <p className="mt-2 text-muted-foreground">Your buddy for smarter learning.</p>
      <section className="mt-10 rounded-xl border border-dashed px-6 py-16 text-center">
        <BookOpen aria-hidden className="mx-auto size-6 text-muted-foreground" />
        <h2 className="mt-4 font-medium">No study activity yet</h2>
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
          Your lessons and progress will appear here once you start learning.
        </p>
      </section>
    </>
  );
}
