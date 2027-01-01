import type { DocumentDetail } from "@budlearn/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Markdown } from "@/components/markdown/markdown";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { documentQuery } from "./queries";

export function StudyGuide({ document: { id, guide } }: { document: DocumentDetail }) {
  const queryClient = useQueryClient();
  const create = useMutation({
    mutationFn: () => api.createStudyGuide(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: documentQuery(id).queryKey }),
  });
  const problem = create.isError ? "Couldn't start the study guide. Try again." : guide.error;

  return (
    <section className="mt-10">
      <h2 className="font-medium">Study guide</h2>
      {guide.status === "ready" ? (
        <>
          {guide.coverage && <p className="mt-1 text-sm text-muted-foreground">{guide.coverage}</p>}
          <div className="mt-4">
            <Markdown text={guide.content} />
          </div>
          <p className="mt-6 text-xs text-muted-foreground">Written by AI from your document. Check important facts.</p>
        </>
      ) : guide.status === "processing" ? (
        <p role="status" className="mt-2 animate-pulse text-sm text-muted-foreground">
          Writing your study guide… Long documents can take a few minutes. You can leave this page.
        </p>
      ) : (
        <>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">
            A summary, the key ideas, terms to know, and questions to check yourself.
          </p>
          {problem && (
            <p role="alert" className="mb-3 text-sm text-destructive">
              {problem}
            </p>
          )}
          <Button variant="outline" disabled={create.isPending} onClick={() => create.mutate()}>
            {guide.status === "failed" ? "Try again" : "Create study guide"}
          </Button>
        </>
      )}
    </section>
  );
}
