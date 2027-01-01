import { PICTURE_SIZES, PICTURE_TYPES, type PictureKind, type Pictures } from "@budlearn/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImageUp } from "lucide-react";
import { type DragEvent, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { picturesQuery, wardrobeQuery } from "@/features/look";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { isLargerThan, pictureMaxMb } from "@/lib/uploads";
import { cn } from "@/lib/utils";
import { cropFor, type View, WHOLE_VIEW } from "./crop";
import { Cropper } from "./cropper";

interface Chosen {
  file: File;
  url: string;
  ratio: number;
}

/** Opens a picture in the browser, so the student can see it before it is sent. */
async function openPicture(file: File): Promise<Chosen> {
  if (!PICTURE_TYPES.some((type) => type === file.type)) throw new Error("Use a PNG, JPG, WebP, GIF or AVIF picture.");
  if (isLargerThan(file, pictureMaxMb)) throw new Error(`Use a picture of up to ${pictureMaxMb} MB.`);
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return { file, url, ratio: image.naturalWidth / image.naturalHeight };
  } catch {
    URL.revokeObjectURL(url);
    throw new Error("This picture can't be opened. Try another one.");
  }
}

/** Chooses, places and saves a picture. */
export function PictureForm({ kind, onDone }: { kind: PictureKind; onDone: () => void }) {
  const queryClient = useQueryClient();
  const { data: pictures } = useQuery(picturesQuery);
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [view, setView] = useState<View>(WHOLE_VIEW);
  const open = useMutation({ mutationFn: openPicture, onSuccess: () => setView(WHOLE_VIEW) });
  const chosen = open.data;
  const url = chosen?.url;
  useEffect(() => (url ? () => URL.revokeObjectURL(url) : undefined), [url]);

  async function show(next: Pictures) {
    queryClient.setQueryData(picturesQuery.queryKey, next);
    await Promise.all(
      [wardrobeQuery.queryKey, ["profile-card"]].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );
    onDone();
  }
  const { width, height } = PICTURE_SIZES[kind];
  const crop = chosen && cropFor(chosen.ratio, width / height, view);
  const save = useMutation({
    mutationFn: async () => {
      if (chosen && crop) await show(await api.uploadPicture(kind, chosen.file, crop));
    },
  });
  const remove = useMutation({ mutationFn: async () => show(await api.removePicture(kind)) });
  const busy = open.isPending || save.isPending || remove.isPending;

  function choose(files: FileList | null) {
    const file = files?.[0];
    if (!file || busy) return;
    save.reset();
    remove.reset();
    open.mutate(file);
  }
  function handleDrag(event: DragEvent) {
    event.preventDefault();
    setDragging(event.type === "dragover");
  }

  const problem = open.isError
    ? open.error.message
    : save.isError
      ? errorMessage(save.error, "Couldn't save it. Check your connection and try again.")
      : remove.isError && "Couldn't remove it. Try again.";

  return (
    <div
      onDragOver={handleDrag}
      onDragLeave={handleDrag}
      onDrop={(event) => {
        handleDrag(event);
        choose(event.dataTransfer.files);
      }}
    >
      <input
        ref={input}
        type="file"
        accept={PICTURE_TYPES.join(",")}
        aria-label="Choose a picture"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          choose(event.target.files);
          // Lets the same file be chosen again after a failure.
          event.target.value = "";
        }}
      />
      {chosen && crop ? (
        <>
          <Cropper kind={kind} url={chosen.url} crop={crop} view={view} onChange={setView} />
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <Button variant="outline" disabled={busy} onClick={() => input.current?.click()}>
              Choose another
            </Button>
            <Button disabled={busy} onClick={() => save.mutate()}>
              {save.isPending ? "Saving…" : "Save"}
            </Button>
          </div>
        </>
      ) : (
        <div
          className={cn(
            "rounded-xl border border-dashed px-6 py-10 text-center transition-colors",
            dragging && "border-ring bg-accent",
          )}
        >
          <div className="flex flex-wrap justify-center gap-2">
            <Button disabled={busy} onClick={() => input.current?.click()}>
              <ImageUp aria-hidden />
              {open.isPending ? "Opening…" : "Choose a picture"}
            </Button>
            {pictures?.[kind] && (
              <Button variant="outline" disabled={busy} onClick={() => remove.mutate()}>
                {remove.isPending ? "Removing…" : "Remove current"}
              </Button>
            )}
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            Or drop one here. PNG, JPG, WebP, GIF or AVIF, up to {pictureMaxMb} MB.
          </p>
          <p className="mt-1 text-sm text-muted-foreground">Anyone signed in to BudLearn will be able to see it.</p>
        </div>
      )}
      {problem && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {problem}
        </p>
      )}
    </div>
  );
}
