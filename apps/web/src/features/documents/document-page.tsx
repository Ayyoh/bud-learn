import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ExternalLink, Layers, ListChecks, MessageCircle, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { ConfirmDelete } from "@/components/confirm-delete";
import { LoadError, Loading } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { Unavailable } from "@/components/unavailable";
import { PageBud } from "@/features/rewards";
import { api } from "@/lib/api";
import { isNotFound } from "@/lib/errors";
import { DocumentConversation } from "./conversation";
import { documentQuery, useDeleteDocument } from "./queries";
import { StudyGuide } from "./study-guide";

export function DocumentPage({ id }: { id: string }) {
  const navigate = useNavigate();
  const [asking, setAsking] = useState(false);
  const askButton = useRef<HTMLButtonElement>(null);
  const { data: document, error, refetch } = useQuery(documentQuery(id));
  const remove = useDeleteDocument(id, () => navigate({ to: "/documents" }));

  if (!document) {
    if (isNotFound(error)) {
      return (
        <Unavailable title="This document isn't available">
          <Button asChild>
            <Link to="/documents">See your documents</Link>
          </Button>
        </Unavailable>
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
      <h1 className="mt-3 text-2xl font-semibold tracking-tight wrap-anywhere">
        {document.name}
        <PageBud small holding="page" />
      </h1>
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
