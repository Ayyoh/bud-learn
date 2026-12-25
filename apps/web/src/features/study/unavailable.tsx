import type { ReactNode } from "react";

export function Unavailable({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="py-16 text-center">
      <h1 className="font-medium">{title}</h1>
      <p className="mt-1 mb-6 text-sm text-muted-foreground">It may have been deleted.</p>
      {children}
    </div>
  );
}
