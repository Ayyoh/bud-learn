import type { DirectMessage } from "@budlearn/contracts";
import { useCallback, useState } from "react";
import { Modal } from "@/components/modal";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

const frame = "block max-w-full overflow-hidden rounded-2xl border bg-muted";
/** Tall enough to recognize, without one picture filling the chat. */
const MAX_WIDTH = 288;
const MAX_HEIGHT = 320;

/** A picture that was sent. Pressing it shows it as large as fits. */
export function SentPicture({ id, picture: { width, height }, sender }: { id: string; picture: NonNullable<DirectMessage["picture"]>; sender: string }) {
  const [open, setOpen] = useState(false);
  const src = api.messagePictureUrl(id);
  const shownWidth = Math.round(Math.min(width, MAX_WIDTH, (MAX_HEIGHT * width) / height));
  return (
    <>
      <button type="button" aria-haspopup="dialog" className={cn(frame, "cursor-zoom-in outline-none focus-visible:ring-3 focus-visible:ring-ring/50")} onClick={() => setOpen(true)}>
        {/* The size is known before it has loaded, so the messages around it don't jump. */}
        <img src={src} alt={`Picture from ${sender}`} width={shownWidth} height={Math.round((shownWidth * height) / width)} loading="lazy" className="h-auto" />
      </button>
      <Modal title={`Picture from ${sender}`} size="xl" open={open} onClose={() => setOpen(false)}>
        <img src={src} alt={`Picture from ${sender}`} width={width} height={height} className="mx-auto h-auto max-h-[80dvh] w-auto max-w-full object-contain" />
      </Modal>
    </>
  );
}

/** A picture that is still only on this device. */
export function LocalPicture({ file, className }: { file: File; className?: string }) {
  const show = useCallback(
    (image: HTMLImageElement | null) => {
      if (!image) return;
      const url = URL.createObjectURL(file);
      image.src = url;
      return () => URL.revokeObjectURL(url);
    },
    [file],
  );
  return <img ref={show} alt={file.name} className={cn(frame, "max-h-80 max-w-72", className)} />;
}
