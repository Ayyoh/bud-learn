import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface SectionProps {
  title: string;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** A titled part of the profile, with something to do or see beside the title. */
export function Section({ title, aside, className, children }: SectionProps) {
  return (
    <section className={cn("mt-10 @4xl:mt-0", className)}>
      <div className="mb-3 flex @4xl:mb-2 items-baseline justify-between gap-3">
        <h2 className="font-medium">{title}</h2>
        {aside && <div className="text-sm text-muted-foreground">{aside}</div>}
      </div>
      {children}
    </section>
  );
}
