import { ApiError } from "@budlearn/api-client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ExternalLink, Layers, ListChecks, MessageCircle, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { ConfirmDelete } from "@/components/confirm-delete";
import { Loading, LoadError } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { DocumentConversation } from "@/features/documents/conversation";
import { documentQuery, documentsQuery } from "@/features/documents/queries";
import { StudyGuide } from "@/features/documents/study-guide";
import { conversationsQuery } from "@/features/tutor/queries";
import { api } from "@/lib/api";

export const Route = createFileRoute("/_app/documents/$id")({ component: DocumentPage });

function DocumentPage() {
  const { id } = Route.useParams();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);
  const askButton = useRef<HTMLButtonElement>(null);
  const { data: document, error, refetch } = useQuery(documentQuery(id));
  const remove = useMutation({
    mutationFn: () => api.deleteDocument(id),
    onSuccess: async () => {
      await navigate({ to: "/documents" });
      queryClient.removeQueries({ queryKey: documentQuery(id).queryKey });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: documentsQuery.queryKey }),
        queryClient.invalidateQueries({ queryKey: conversationsQuery.queryKey }),
      ]);
    },
  });

  if (!document) {
    if (error instanceof ApiError && error.status === 404) {
      return (
        <div className="py-16 text-center">
          <h1 className="font-medium">This document isn't available</h1>
          <p className="mt-1 mb-6 text-sm text-muted-foreground">It may have been deleted.</p>
          <Button asChild>
            <Link to="/documents">See your documents</Link>
          </Button>
        </div>
      );
    }
    if (error) return <LoadError message="Couldn't load this document." onRetry={() => void refetch()} />;
    return <Loading label="Loading document…" />;
  }

  return (
    <div className="flex min-h-[calc(100dvh-8rem)] flex-col items-stretch md:min-h-[calc(100dvh-6rem)]">
      <Button asChild variant="ghost" size="sm" className="-ml-3 self-start text-muted-foreground">
        <Link to="/documents">
          <ArrowLeft aria-hidden />
          Documents
        </Link>
      </Button>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight wrap-anywhere">{document.name}</h1>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        {document.status === "ready" && (
          <>
            <Button ref={askButton} onClick={() => setAsking(true)}>
              <MessageCircle aria-hidden />
              Ask about this
            </Button>
            <Button asChild variant="outline">
              <Link to="/quizzes" search={{ document: id }}>
                <ListChecks aria-hidden />
                Quiz me
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/flashcards" search={{ document: id }}>
                <Layers aria-hidden />
                Make flashcards
              </Link>
            </Button>
          </>
        )}
        <Button asChild variant="outline">
          <a href={api.documentFileUrl(id)} target="_blank" rel="noreferrer">
            <ExternalLink aria-hidden />
            Open original
          </a>
        </Button>
        <ConfirmDelete
          title={`Delete ${document.name}?`}
          description="The document, its study guide and your conversation about it will be removed for good. Quizzes and flashcards made from it stay."
          onConfirm={() => remove.mutate()}
        >
          <Button variant="ghost" size="icon" aria-label="Delete document" disabled={remove.isPending}>
            <Trash2 aria-hidden />
          </Button>
        </ConfirmDelete>
      </div>
      {remove.isError && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          Couldn't delete the document. Try again.
        </p>
      )}
      {document.status === "processing" && (
        <p role="status" className="mt-8 animate-pulse text-sm text-muted-foreground">
          Reading your document… You can leave this page.
        </p>
      )}
      {document.status === "failed" && (
        <p role="alert" className="mt-8 text-sm text-destructive">
          {document.error}
        </p>
      )}
      {document.status === "ready" && (
        <>
          <StudyGuide document={document} />
          <DocumentConversation
            key={id}
            documentId={id}
            asking={asking}
            onAsked={() => setAsking(false)}
            onDismiss={() => {
              setAsking(false);
              askButton.current?.focus();
            }}
          />
        </>
      )}
    </div>
  );
}
