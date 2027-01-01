import type { ReactNode } from "react";

interface UnavailableProps {
  title: string;
  reason?: string;
  /** Where to go instead. */
  children: ReactNode;
}

/** Shown in place of something that can't be found. */
export function Unavailable({ title, reason = "It may have been deleted.", children }: UnavailableProps) {
  return (
    <div className="py-16 text-center">
      <h1 className="font-medium">{title}</h1>
      <p className="mt-1 mb-6 text-sm text-muted-foreground">{reason}</p>
      {children}
    </div>
  );
}
