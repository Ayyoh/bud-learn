import type { StudySet } from "@budlearn/contracts";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";

interface SetProgressProps {
  set: StudySet;
  /** Such as "quiz". */
  noun: string;
  retry: () => Promise<unknown>;
}

/** Shown in place of a quiz or deck until it is ready. */
export function SetProgress({ set, noun, retry }: SetProgressProps) {
  const again = useMutation({ mutationFn: retry });
  if (set.status === "processing") {
    return (
      <p role="status" className="mt-8 animate-pulse text-sm text-muted-foreground">
        Writing your {noun}… This usually takes under a minute. You can leave this page.
      </p>
    );
  }
  return (
    <div className="mt-8">
      <p role="alert" className="mb-3 text-sm text-destructive">
        {again.isError ? "Couldn't start again. Try once more." : set.error}
      </p>
      <Button variant="outline" disabled={again.isPending} onClick={() => again.mutate()}>
        Try again
      </Button>
    </div>
  );
}
