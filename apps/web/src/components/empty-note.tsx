import type { ReactNode } from "react";

/** Stands where a list will be. */
export function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed px-6 py-12 text-center text-sm text-muted-foreground">{children}</p>
  );
}
