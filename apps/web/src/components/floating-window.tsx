import { Maximize2, Minimize2, X } from "lucide-react";
import { type KeyboardEvent, type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { type Edges, fitRect, moveRect, type Rect, resizeRect, startRect, type WindowShape } from "./window-rect";

const KEY_STEP = 24;

const handles: { edges: Edges; className: string }[] = [
  { edges: "n", className: "inset-x-3 -top-1 h-2 cursor-ns-resize" },
  { edges: "s", className: "inset-x-3 -bottom-1 h-2 cursor-ns-resize" },
  { edges: "e", className: "inset-y-3 -right-1 w-2 cursor-ew-resize" },
  { edges: "w", className: "inset-y-3 -left-1 w-2 cursor-ew-resize" },
  { edges: "ne", className: "-top-1 -right-1 size-4 cursor-nesw-resize" },
  { edges: "sw", className: "-bottom-1 -left-1 size-4 cursor-nesw-resize" },
  { edges: "nw", className: "-top-1 -left-1 size-4 cursor-nwse-resize" },
  { edges: "se", className: "-right-1 -bottom-1 size-5 cursor-nwse-resize" },
];

const viewport = () => ({ width: window.innerWidth, height: window.innerHeight });

function savedRect(storageKey: string, shape: WindowShape): Rect {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "null");
    if (saved && typeof saved === "object") {
      const { x, y, width, height } = saved as Record<string, unknown>;
      if ([x, y, width, height].every(Number.isFinite)) {
        return fitRect({ x, y, width, height } as Rect, viewport(), shape.minSize);
      }
    }
  } catch {
    // Unreadable or blocked storage just means starting from the default place.
  }
  return startRect(viewport(), shape);
}

/** Where a window stands among the others. Given by whatever keeps track of the open windows. */
export interface WindowControls {
  /** Drawn above the other windows. */
  front: boolean;
  /** The student clicked or moved focus into the window. */
  onActivate: () => void;
  onClose: () => void;
}

interface FloatingWindowProps extends WindowControls {
  title: string;
  /** Keep this constant for the life of the window. */
  shape: WindowShape;
  children: ReactNode;
}

/** A window inside the page: drag the title bar to move it, or any edge or corner to resize it. */
export function FloatingWindow({ title, shape, front, onActivate, onClose, children }: FloatingWindowProps) {
  const { minSize } = shape;
  const storageKey = `budlearn-${title.toLowerCase()}-window`;
  const [rect, setRect] = useState(() => savedRect(storageKey, shape));
  const [maximized, setMaximized] = useState(false);
  const drag = useRef<{ x: number; y: number; rect: Rect; edges: Edges | null } | null>(null);

  useEffect(() => {
    const keepOnScreen = () => setRect((current) => fitRect(current, viewport(), minSize));
    window.addEventListener("resize", keepOnScreen);
    return () => window.removeEventListener("resize", keepOnScreen);
  }, [minSize]);
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(rect));
    } catch {
      // The window still works; its place just isn't remembered.
    }
  }, [rect, storageKey]);

  const dragging = (edges: Edges | null) => ({
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (event.button !== 0 || maximized || (event.target as Element).closest("button")) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { x: event.clientX, y: event.clientY, rect, edges };
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      const start = drag.current;
      if (!start) return;
      const [dx, dy] = [event.clientX - start.x, event.clientY - start.y];
      setRect(
        start.edges
          ? resizeRect(start.rect, start.edges, dx, dy, viewport(), minSize)
          : moveRect(start.rect, dx, dy, viewport(), minSize),
      );
    },
    onLostPointerCapture() {
      drag.current = null;
    },
  });

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!step || maximized || event.target !== event.currentTarget) return;
    event.preventDefault();
    const [dx = 0, dy = 0] = step.map((direction) => direction * KEY_STEP);
    setRect((current) =>
      event.shiftKey ? resizeRect(current, "se", dx, dy, viewport(), minSize) : moveRect(current, dx, dy, viewport(), minSize),
    );
  }

  // Outside the page layout, so nothing can clip it. Dialogs (z-50) still open on top.
  return createPortal(
    <section
      role="dialog"
      aria-label={title}
      onPointerDownCapture={onActivate}
      onFocusCapture={onActivate}
      className={cn(
        front ? "z-41" : "z-40",
        "fixed flex flex-col border bg-card text-card-foreground shadow-2xl",
        maximized ? "inset-0" : "rounded-xl",
      )}
      style={maximized ? undefined : { left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
    >
      <header
        // Focusable so the window can be moved and resized without a mouse.
        tabIndex={0}
        role="group"
        aria-label={`${title} window. Arrow keys move it; Shift and arrow keys resize it.`}
        className={cn(
          "flex shrink-0 touch-none items-center gap-1 rounded-t-xl border-b py-1.5 pr-2 pl-4 outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50",
          !maximized && "cursor-move",
        )}
        onDoubleClick={(event) => {
          if (!(event.target as Element).closest("button")) setMaximized(!maximized);
        }}
        onKeyDown={handleKeyDown}
        {...dragging(null)}
      >
        <h2 className="mr-auto text-sm font-medium">{title}</h2>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={maximized ? "Restore size" : "Maximize"}
          title={maximized ? "Restore size" : "Maximize"}
          onClick={() => setMaximized(!maximized)}
        >
          {maximized ? <Minimize2 aria-hidden /> : <Maximize2 aria-hidden />}
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label={`Close ${title.toLowerCase()}`} title="Close" onClick={onClose}>
          <X aria-hidden />
        </Button>
      </header>
      {children}
      {!maximized &&
        handles.map(({ edges, className }) => (
          <div
            key={edges}
            aria-hidden
            data-resize={edges}
            className={cn("absolute touch-none", className)}
            {...dragging(edges)}
          />
        ))}
    </section>,
    document.body,
  );
}
