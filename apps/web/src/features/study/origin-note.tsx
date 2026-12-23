import type { Origin } from "@budlearn/contracts";
import { FileText } from "lucide-react";

/** Where a question or card came from, opening to the passage itself. */
export function OriginNote({ origin }: { origin: Origin }) {
  if (!origin) return null;
  const { documentName, page, excerpt } = origin;
  return (
    <details className="text-sm text-muted-foreground">
      <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded-sm outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
        <FileText aria-hidden className="size-3.5 shrink-0" />
        <span className="wrap-anywhere">{page ? `${documentName}, page ${page}` : documentName}</span>
      </summary>
      <blockquote className="mt-2 max-h-48 overflow-y-auto border-l-2 pl-3 wrap-anywhere">{excerpt}</blockquote>
    </details>
  );
}
