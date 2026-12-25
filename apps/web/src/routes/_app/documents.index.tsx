import type { Document } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { FileText } from "lucide-react";
import { Loading, LoadError } from "@/components/query-state";
import { SortableList } from "@/components/sortable-list";
import { documentsQuery } from "@/features/documents/queries";
import { Upload } from "@/features/documents/upload";
import { liftedRow, rowLink, rowList } from "@/features/study/set-list";
import { useListOrder } from "@/lib/use-list-order";

export const Route = createFileRoute("/_app/documents/")({ component: DocumentsPage });

function DocumentsPage() {
  const { data: documents, isError, refetch } = useQuery(documentsQuery);
  const order = useListOrder("documents", documentsQuery.queryKey);
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Documents</h1>
      <p className="mt-2 mb-8 text-muted-foreground">
        Upload your lessons and notes. The tutor can answer from them and show you where it looked.
      </p>
      <Upload />
      {documents ? (
        documents.length > 0 && (
          <div className="mt-8">
            <SortableList label="Your documents" items={documents} nameOf={({ name }) => name} className={rowList} liftedClassName={liftedRow} {...order}>
              {(document) => <DocumentRow document={document} />}
            </SortableList>
          </div>
        )
      ) : isError ? (
        <LoadError message="Couldn't load your documents." onRetry={() => void refetch()} />
      ) : (
        <Loading label="Loading documents…" />
      )}
    </>
  );
}

function describe({ status, pageCount, createdAt }: Document): string {
  if (status === "processing") return "Reading…";
  if (status === "failed") return "Couldn't be read";
  const added = `Added ${new Date(createdAt).toLocaleDateString()}`;
  return pageCount ? `${pageCount} ${pageCount === 1 ? "page" : "pages"} · ${added}` : added;
}

function DocumentRow({ document }: { document: Document }) {
  return (
      <Link
        to="/documents/$id"
        params={{ id: document.id }}
        className={rowLink}
      >
        <FileText aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{document.name}</span>
          <span
            className={`block text-xs ${document.status === "failed" ? "text-destructive" : "text-muted-foreground"}`}
          >
            {describe(document)}
          </span>
        </span>
      </Link>
  );
}
