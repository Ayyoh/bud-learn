import { type Crop, PICTURE_SIZES, type PictureKind } from "@budlearn/contracts";
import { type KeyboardEvent, type PointerEvent, useRef } from "react";
import { cn } from "@/lib/utils";
import { MAX_ZOOM, moveBy, type View } from "./crop";

const KEY_STEP = 0.05;
const keys: Record<string, [right: number, down: number]> = {
  ArrowLeft: [-KEY_STEP, 0],
  ArrowRight: [KEY_STEP, 0],
  ArrowUp: [0, -KEY_STEP],
  ArrowDown: [0, KEY_STEP],
};
const percent = (value: number) => `${value * 100}%`;

interface CropperProps {
  kind: PictureKind;
  url: string;
  crop: Crop;
  view: View;
  onChange: (view: View) => void;
}

/** Shows a picture in the shape it will have. Dragging or the arrow keys move it, and the slider zooms in. */
export function Cropper({ kind, url, crop, view, onChange }: CropperProps) {
  const last = useRef<{ x: number; y: number } | null>(null);
  const { width, height } = PICTURE_SIZES[kind];

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    last.current = { x: event.clientX, y: event.clientY };
  }
  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!last.current) return;
    const { clientWidth, clientHeight } = event.currentTarget;
    // The picture follows the pointer, so what is seen moves the other way.
    onChange(moveBy(crop, view, (last.current.x - event.clientX) / clientWidth, (last.current.y - event.clientY) / clientHeight));
    last.current = { x: event.clientX, y: event.clientY };
  }
  function handleKeyDown(event: KeyboardEvent) {
    const step = keys[event.key];
    if (!step) return;
    event.preventDefault();
    onChange(moveBy(crop, view, ...step));
  }

  return (
    <div>
      <div
        role="group"
        tabIndex={0}
        aria-label="Picture. Drag it or use the arrow keys to move it."
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={() => (last.current = null)}
        onPointerCancel={() => (last.current = null)}
        onKeyDown={handleKeyDown}
        style={{ aspectRatio: width / height }}
        className={cn(
          "relative mx-auto cursor-grab touch-none overflow-hidden bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing",
          kind === "avatar" ? "w-56 max-w-full rounded-full" : "w-full rounded-xl",
        )}
      >
        <img
          src={url}
          alt=""
          draggable={false}
          className="absolute max-w-none select-none"
          style={{
            width: percent(1 / crop.width),
            height: percent(1 / crop.height),
            left: percent(-crop.left / crop.width),
            top: percent(-crop.top / crop.height),
          }}
        />
      </div>
      <label className="mx-auto mt-4 flex max-w-xs items-center gap-3 text-sm">
        Zoom
        <input
          type="range"
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          value={view.zoom}
          onChange={(event) => onChange({ ...view, zoom: Number(event.target.value) })}
          className="flex-1 accent-foreground"
        />
      </label>
    </div>
  );
}
