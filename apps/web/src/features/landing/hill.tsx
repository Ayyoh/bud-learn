import { cn } from "@/lib/utils";

/** The top of a hill. What follows it goes on in the same color. */
export function Hill({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 1440 160" preserveAspectRatio="none" className={cn("block w-full text-meadow", className)}>
      <path d="M0 110C260 20 480 0 720 0s480 24 720 120v41H0z" fill="currentColor" />
    </svg>
  );
}
