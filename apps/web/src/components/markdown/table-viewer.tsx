import { X, ZoomIn, ZoomOut } from "lucide-react";
import { Dialog } from "radix-ui";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/** How many times larger than fitting the screen. */
const LARGEST = 5;
const STEP = 1.5;

interface TableViewerProps {
  open: boolean;
  onClose: () => void;
  /** The rows of the table. */
  children: ReactNode;
}

/** Shows a table over the whole screen, where it zooms and moves like a photo but stays sharp. */
export function TableViewer({ open, onClose, children }: TableViewerProps) {
  return (
    // What happens in here isn't meant for what the table is in, such as a flashcard that turns over.
    <div className="contents" onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
      <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
        <Dialog.Portal>
          <Dialog.Content
            aria-describedby={undefined}
            className="fixed inset-0 z-50 flex flex-col bg-background outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0"
          >
            <Zoomable>{children}</Zoomable>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}

const between = ([a, b]: Touch[]) => (a && b ? Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) : 0);

function Zoomable({ children }: { children: ReactNode }) {
  const area = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const zoomTo = useRef<(next: number, at?: { x: number; y: number }) => void>(() => {});

  useLayoutEffect(() => {
    const view = area.current;
    const content = sheet.current;
    if (!view || !content) return;
    let current = 1;
    let fitted = 1;

    /** Zooms while whatever is at the given point of the screen, or else its middle, stays there. */
    const zoom = (next: number, at?: { x: number; y: number }) => {
      const box = view.getBoundingClientRect();
      const x = at ? at.x - box.left : box.width / 2;
      const y = at ? at.y - box.top : box.height / 2;
      const scaled = Math.min(LARGEST, Math.max(1, next));
      const left = ((view.scrollLeft + x) * scaled) / current - x;
      const top = ((view.scrollTop + y) * scaled) / current - y;
      current = scaled;
      content.style.zoom = String(fitted * scaled);
      view.scrollTo({ left, top });
      setScale(scaled);
    };
    const fit = () => {
      content.style.zoom = "1";
      fitted = content.offsetWidth > view.clientWidth ? view.clientWidth / content.offsetWidth : 1;
      content.style.zoom = String(fitted * current);
    };
    fit();
    zoomTo.current = (factor) => zoom(current * factor);

    let pinch: { distance: number; scale: number } | null = null;
    const start = (event: TouchEvent) => {
      const touches = [...event.touches];
      pinch = touches.length === 2 ? { distance: between(touches), scale: current } : null;
    };
    const move = (event: TouchEvent) => {
      const touches = [...event.touches];
      const [a, b] = touches;
      if (!pinch || !a || !b) return;
      event.preventDefault();
      zoom((pinch.scale * between(touches)) / pinch.distance, { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 });
    };
    const controller = new AbortController();
    const { signal } = controller;
    view.addEventListener("touchstart", start, { signal, passive: true });
    view.addEventListener("touchend", start, { signal });
    // Not passive, or the browser would zoom the whole page instead.
    view.addEventListener("touchmove", move, { signal, passive: false });
    window.addEventListener("resize", fit, { signal });
    return () => controller.abort();
  }, []);

  return (
    <>
      <header className="flex shrink-0 items-center gap-1 border-b py-1.5 pr-2 pl-5">
        <Dialog.Title className="mr-auto text-sm font-medium">Table</Dialog.Title>
        <Button variant="ghost" size="icon" aria-label="Zoom out" disabled={scale <= 1} onClick={() => zoomTo.current(1 / STEP)}>
          <ZoomOut aria-hidden />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Zoom in" disabled={scale >= LARGEST} onClick={() => zoomTo.current(STEP)}>
          <ZoomIn aria-hidden />
        </Button>
        <Dialog.Close asChild>
          <Button variant="ghost" size="icon" aria-label="Close table">
            <X aria-hidden />
          </Button>
        </Dialog.Close>
      </header>
      <div ref={area} className="min-h-0 flex-1 touch-pan-x touch-pan-y overflow-auto overscroll-contain">
        <div ref={sheet} className="markdown w-max max-w-[45rem] p-4">
          <table>{children}</table>
        </div>
      </div>
    </>
  );
}
