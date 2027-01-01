import { Maximize2 } from "lucide-react";
import { type MouseEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { TableViewer } from "./table-viewer";

/** Tailwind's `sm`: anything narrower is treated as a phone. */
const PHONE_BELOW = 640;
/** Any smaller and the text turns to specks, so long words get broken up instead. */
const SMALLEST = 0.5;

/** Shrinks a table that is too wide for a phone until all of its columns show, like a picture of it would. */
function fit(frame: HTMLElement, table: HTMLElement) {
  table.style.zoom = "1";
  table.style.overflowWrap = "";
  if (window.innerWidth >= PHONE_BELOW || table.offsetWidth <= frame.clientWidth) return;
  let scale = frame.clientWidth / table.offsetWidth;
  if (scale < SMALLEST) {
    scale = SMALLEST;
    table.style.overflowWrap = "anywhere";
  }
  table.style.zoom = String(scale);
  // Borders and letters don't shrink by exactly as much, which can leave it a few pixels too wide.
  for (let tries = 0; tries < 3 && frame.scrollWidth > frame.clientWidth; tries++) {
    scale *= (frame.clientWidth - 1) / frame.scrollWidth;
    table.style.zoom = String(scale);
  }
}

/** A table in a text. On phones it always fits the screen, and a tap opens it large enough to zoom into. */
export function Table({ children }: { children?: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  const table = useRef<HTMLTableElement>(null);
  const [open, setOpen] = useState(false);

  // After every render, since a reply that is still being written keeps adding to the table.
  useLayoutEffect(() => {
    if (frame.current && table.current) fit(frame.current, table.current);
  });
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      if (frame.current && table.current) fit(frame.current, table.current);
    });
    if (frame.current) observer.observe(frame.current);
    // Its words get wider or narrower when the font arrives.
    if (table.current) observer.observe(table.current);
    return () => observer.disconnect();
  }, []);

  function handleTap(event: MouseEvent) {
    if (window.innerWidth >= PHONE_BELOW || (event.target as Element).closest("a, button")) return;
    // A flashcard would also turn over.
    event.stopPropagation();
    setOpen(true);
  }

  return (
    <div>
      <div ref={frame} onClick={handleTap} className="overflow-x-auto">
        <table ref={table}>{children}</table>
      </div>
      <Button
        variant="ghost"
        size="sm"
        className="mt-1 text-muted-foreground sm:hidden"
        onClick={(event) => {
          event.stopPropagation();
          setOpen(true);
        }}
      >
        <Maximize2 aria-hidden />
        Enlarge table
      </Button>
      <TableViewer open={open} onClose={() => setOpen(false)}>
        {children}
      </TableViewer>
    </div>
  );
}
