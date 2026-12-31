import type { MessagePreview } from "@budlearn/contracts";
import { cn } from "@/lib/utils";
import { describe } from "./describe";

/** The message that another one answers, in short. */
export function Quote({ message, label, onOpen, className }: { message: MessagePreview; label?: string; onOpen?: (() => void) | undefined; className?: string }) {
  const name = label ?? (message.mine ? "You" : message.from);
  const content = (
    <>
      <span className="block truncate font-medium text-foreground">{name}</span>
      <span className="line-clamp-2 wrap-anywhere">{describe(message)}</span>
    </>
  );
  const look = cn("block max-w-full min-w-0 border-l-2 border-foreground/30 py-0.5 pl-2.5 text-left text-xs text-muted-foreground", className);
  if (!onOpen) return <span className={look}>{content}</span>;
  return (
    <button type="button" aria-label={`Go to the message of ${name}: ${describe(message)}`} className={cn(look, "rounded-r-sm outline-none hover:border-foreground focus-visible:ring-3 focus-visible:ring-ring/50")} onClick={onOpen}>
      {content}
    </button>
  );
}
