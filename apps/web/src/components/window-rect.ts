export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface Size {
  width: number;
  height: number;
}
/** Which sides a drag moves: any mix of n, s, e and w. */
export type Edges = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

/** What sets one kind of window apart from another. */
export interface WindowShape {
  minSize: Size;
  /** Size and corner on first use. After that the student's own choice is remembered. */
  startSize: Size;
  startCorner: "top-right" | "bottom-right";
}

const MARGIN = 16;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));

/** Shrinks and moves the window as needed so all of it stays on screen. */
export function fitRect(rect: Rect, viewport: Size, minSize: Size): Rect {
  const width = clamp(rect.width, Math.min(minSize.width, viewport.width), viewport.width);
  const height = clamp(rect.height, Math.min(minSize.height, viewport.height), viewport.height);
  return {
    x: clamp(rect.x, 0, viewport.width - width),
    y: clamp(rect.y, 0, viewport.height - height),
    width,
    height,
  };
}

export function moveRect(rect: Rect, dx: number, dy: number, viewport: Size, minSize: Size): Rect {
  return fitRect({ ...rect, x: rect.x + dx, y: rect.y + dy }, viewport, minSize);
}

/** The sides that aren't being dragged stay where they are. */
export function resizeRect(rect: Rect, edges: Edges, dx: number, dy: number, viewport: Size, minSize: Size): Rect {
  let left = rect.x;
  let top = rect.y;
  let right = rect.x + rect.width;
  let bottom = rect.y + rect.height;
  const minWidth = Math.min(minSize.width, viewport.width);
  const minHeight = Math.min(minSize.height, viewport.height);
  if (edges.includes("w")) left = clamp(left + dx, 0, right - minWidth);
  if (edges.includes("e")) right = clamp(right + dx, left + minWidth, viewport.width);
  if (edges.includes("n")) top = clamp(top + dy, 0, bottom - minHeight);
  if (edges.includes("s")) bottom = clamp(bottom + dy, top + minHeight, viewport.height);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

export function startRect(viewport: Size, { startSize, startCorner, minSize }: WindowShape): Rect {
  const width = Math.min(startSize.width, viewport.width - MARGIN * 2);
  const height = Math.min(startSize.height, viewport.height - MARGIN * 2);
  const y = startCorner === "top-right" ? MARGIN : viewport.height - height - MARGIN;
  return fitRect({ x: viewport.width - width - MARGIN, y, width, height }, viewport, minSize);
}
