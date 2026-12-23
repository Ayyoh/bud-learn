import type { StudySet } from "@budlearn/contracts";
import type { ReactNode } from "react";

/** The look shared by the lists of documents, quizzes and decks. */
export const rowList = "divide-y rounded-xl border bg-card *:first:*:rounded-t-xl *:last:*:rounded-b-xl";
export const liftedRow = "rounded-xl bg-card ring-1 ring-foreground/25";
export const rowLink =
  "flex items-center gap-3 px-4 py-3 rounded-[inherit] outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50";

export function SetRowText({ set, detail, noun }: { set: StudySet; detail: string; noun: string }) {
  const failed = set.status === "failed";
  return (
    <span className="mr-auto min-w-0">
      <span className="block truncate text-sm font-medium">{set.title}</span>
      <span className={`block truncate text-xs ${failed ? "text-destructive" : "text-muted-foreground"}`}>
        {failed ? `The ${noun} couldn't be written` : set.status === "processing" ? "Writing…" : detail}
      </span>
    </span>
  );
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed px-6 py-12 text-center text-sm text-muted-foreground">{children}</p>
  );
}
