import type { StudySet } from "@budlearn/contracts";

/** A quiz or deck in a list. */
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
