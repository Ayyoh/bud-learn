import { DOCUMENT_EXTENSIONS } from "@budlearn/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FileUp } from "lucide-react";
import { type DragEvent, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { documentMaxMb, isLargerThan } from "@/lib/uploads";
import { cn } from "@/lib/utils";
import { documentsQuery } from "./queries";

function problemWith(file: File): string | null {
  if (!DOCUMENT_EXTENSIONS.some((extension) => file.name.toLowerCase().endsWith(extension))) {
    return "This type of file isn't supported.";
  }
  if (isLargerThan(file, documentMaxMb)) return `This file is larger than ${documentMaxMb} MB.`;
  return file.size === 0 ? "This file is empty." : null;
}

export function Upload() {
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const upload = useMutation({
    /** Sends files one at a time, and returns what went wrong with those that failed. */
    mutationFn: async (files: File[]) => {
      const problems: string[] = [];
      for (const file of files) {
        let problem = problemWith(file);
        if (!problem) {
          try {
            await api.uploadDocument(file);
            await queryClient.invalidateQueries({ queryKey: documentsQuery.queryKey });
          } catch (error) {
            problem = errorMessage(error, "Couldn't upload it. Check your connection and try again.");
          }
        }
        if (problem) problems.push(`${file.name}: ${problem}`);
      }
      return problems;
    },
  });

  function send(files: FileList | null) {
    if (files?.length && !upload.isPending) upload.mutate([...files]);
  }
  function handleDrag(event: DragEvent) {
    event.preventDefault();
    setDragging(event.type === "dragover");
  }

  return (
    <div>
      <div
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={(event) => {
          handleDrag(event);
          send(event.dataTransfer.files);
        }}
        className={cn(
          "rounded-xl border border-dashed px-6 py-10 text-center transition-colors",
          dragging && "border-ring bg-accent",
        )}
      >
        <input
          ref={input}
          type="file"
          multiple
          accept={DOCUMENT_EXTENSIONS.join(",")}
          aria-label="Choose documents to upload"
          className="sr-only"
          tabIndex={-1}
          onChange={(event) => {
            send(event.target.files);
            // Lets the same file be chosen again after a failure.
            event.target.value = "";
          }}
        />
        <Button disabled={upload.isPending} onClick={() => input.current?.click()}>
          <FileUp aria-hidden />
          {upload.isPending ? "Uploading…" : "Upload documents"}
        </Button>
        <p className="mt-3 text-sm text-muted-foreground">
          Or drop files here. PDF, Word (.docx), text, or images (PNG, JPG), up to {documentMaxMb} MB each.
        </p>
      </div>
      {upload.data && upload.data.length > 0 && (
        <ul role="alert" className="mt-3 space-y-1 text-sm text-destructive">
          {upload.data.map((problem) => (
            <li key={problem} className="wrap-anywhere">
              {problem}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
