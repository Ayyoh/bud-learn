import { type Drawing, drawingNameSchema } from "@budlearn/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Pencil, Plus, Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { ConfirmDelete } from "@/components/confirm-delete";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { drawingsQuery } from "./queries";
import type { Board } from "./use-board";

export function DrawingList({ board }: { board: Board }) {
  const { data: drawings, isError, refetch } = useQuery(drawingsQuery);
  return (
    <nav aria-label="Saved drawings" className="flex w-48 shrink-0 flex-col border-r">
      <div className="p-2">
        <Button
          variant="secondary"
          size="sm"
          className="w-full"
          disabled={board.busy}
          onClick={() => void board.open(null)}
        >
          <Plus aria-hidden />
          New drawing
        </Button>
      </div>
      {drawings ? (
        drawings.length > 0 ? (
          <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-2">
            {drawings.map((drawing) => (
              <DrawingRow key={drawing.id} drawing={drawing} board={board} />
            ))}
          </ul>
        ) : (
          <p className="px-4 py-2 text-xs text-muted-foreground">Your saved drawings will appear here.</p>
        )
      ) : isError ? (
        <div role="alert" className="space-y-2 px-4 py-2 text-xs text-destructive">
          <p>Couldn't load your drawings.</p>
          <Button variant="outline" size="xs" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <p role="status" className="px-4 py-2 text-xs text-muted-foreground">
          Loading…
        </p>
      )}
    </nav>
  );
}

function DrawingRow({ drawing, board }: { drawing: Drawing; board: Board }) {
  const queryClient = useQueryClient();
  const [renaming, setRenaming] = useState(false);
  const rename = useMutation({
    mutationFn: (name: string) => api.renameDrawing(drawing.id, name),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: drawingsQuery.queryKey });
      setRenaming(false);
    },
  });

  function handleRename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = drawingNameSchema.safeParse(new FormData(event.currentTarget).get("name"));
    if (!parsed.success || parsed.data === drawing.name) setRenaming(false);
    else rename.mutate(parsed.data);
  }

  if (renaming) {
    return (
      <li>
        <form onSubmit={handleRename} className="flex items-center gap-1">
          <Input
            autoFocus
            name="name"
            aria-label={`New name for ${drawing.name}`}
            aria-invalid={rename.isError || undefined}
            defaultValue={drawing.name}
            maxLength={80}
            className="h-8"
            onFocus={(event) => event.currentTarget.select()}
            onKeyDown={(event) => {
              if (event.key === "Escape") setRenaming(false);
            }}
          />
          <Button type="submit" variant="ghost" size="icon-sm" aria-label="Save name" disabled={rename.isPending}>
            <Check aria-hidden />
          </Button>
        </form>
        {rename.isError && (
          <p role="alert" className="px-2 py-1 text-xs text-destructive">
            Couldn't rename it. Try again.
          </p>
        )}
      </li>
    );
  }

  const open = drawing.id === board.currentId;
  return (
    <li className={cn("flex items-center rounded-md hover:bg-accent", open && "bg-accent")}>
      <button
        type="button"
        aria-current={open || undefined}
        title={drawing.name}
        disabled={board.busy}
        onClick={() => void board.open(drawing.id)}
        className={cn(
          "min-w-0 flex-1 truncate rounded-md py-1.5 pl-2 text-left text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
          !open && "text-muted-foreground",
        )}
      >
        {drawing.name}
      </button>
      <Button variant="ghost" size="icon-xs" aria-label={`Rename ${drawing.name}`} onClick={() => setRenaming(true)}>
        <Pencil aria-hidden />
      </Button>
      <ConfirmDelete
        title={`Delete ${drawing.name}?`}
        description="This drawing will be removed for good."
        onConfirm={() => void board.remove(drawing.id)}
      >
        <Button variant="ghost" size="icon-xs" aria-label={`Delete ${drawing.name}`} disabled={board.busy}>
          <Trash2 aria-hidden />
        </Button>
      </ConfirmDelete>
    </li>
  );
}
