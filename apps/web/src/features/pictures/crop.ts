import type { Crop } from "@budlearn/contracts";

/** Where the student looks at a picture: the middle of the view in fractions of the picture, and how far they zoomed in. */
export interface View {
  x: number;
  y: number;
  zoom: number;
}
export const WHOLE_VIEW: View = { x: 0.5, y: 0.5, zoom: 1 };
export const MAX_ZOOM = 4;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** The largest part with this shape at this zoom, kept inside the picture. Both ratios are width over height. */
export function cropFor(pictureRatio: number, shapeRatio: number, { x, y, zoom }: View): Crop {
  const width = Math.min(1, shapeRatio / pictureRatio) / zoom;
  const height = Math.min(1, pictureRatio / shapeRatio) / zoom;
  return { left: clamp(x - width / 2, 0, 1 - width), top: clamp(y - height / 2, 0, 1 - height), width, height };
}

/** Moves the view by a part of what is seen. Starts from where the picture is, so going past an edge is never stored up. */
export function moveBy(crop: Crop, view: View, right: number, down: number): View {
  return {
    ...view,
    x: clamp(crop.left + crop.width / 2 + right * crop.width, crop.width / 2, 1 - crop.width / 2),
    y: clamp(crop.top + crop.height / 2 + down * crop.height, crop.height / 2, 1 - crop.height / 2),
  };
}
