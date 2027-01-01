import type { BoardItem, Stroke } from "@budlearn/contracts";

/** Erasing is a stroke in this color, so it can rub out part of a line and be undone. */
export const BOARD_COLOR = "#1a1d1b";

export const chalkColors = [
  { name: "White", value: "#f5f5f5" },
  { name: "Yellow", value: "#fde047" },
  { name: "Orange", value: "#fdba74" },
  { name: "Red", value: "#fca5a5" },
  { name: "Green", value: "#86efac" },
  { name: "Blue", value: "#93c5fd" },
] as const;

export const sizes = [
  { name: "Small", line: 2, text: 18, eraser: 16 },
  { name: "Medium", line: 4, text: 26, eraser: 36 },
  { name: "Large", line: 8, text: 40, eraser: 72 },
] as const;
export type BoardSize = (typeof sizes)[number];

export type { BoardItem, Stroke };
export type Point = Stroke["points"][number];

export const LINE_HEIGHT = 1.25;
export const BASELINE = 0.98;

/** A smooth SVG path; a single point becomes a dot. */
export function strokePath(points: Point[]): string {
  const [first, ...rest] = points;
  if (!first) return "";
  if (rest.length === 0) return `M${first[0]} ${first[1]}l0.01 0`;
  let path = `M${first[0]} ${first[1]}`;
  rest.forEach(([x, y], index) => {
    const next = rest[index + 1];
    path += next ? `Q${x} ${y} ${(x + next[0]) / 2} ${(y + next[1]) / 2}` : `L${x} ${y}`;
  });
  return path;
}

/** How far the content reaches, so a shrunken window can scroll to it. */
export function contentSize(items: BoardItem[]) {
  let width = 0;
  let height = 0;
  for (const item of items) {
    if (item.type === "text") {
      const lines = item.text.split("\n");
      width = Math.max(width, item.x + Math.max(...lines.map(({ length }) => length)) * item.size * 0.62);
      height = Math.max(height, item.y + lines.length * item.size * LINE_HEIGHT);
    } else if (item.color !== BOARD_COLOR) {
      for (const [x, y] of item.points) {
        width = Math.max(width, x + item.width);
        height = Math.max(height, y + item.width);
      }
    }
  }
  return { width: Math.ceil(width), height: Math.ceil(height) };
}

export interface BoardHistory {
  past: BoardItem[][];
  items: BoardItem[];
  future: BoardItem[][];
}
export type BoardAction =
  | { type: "load"; items: BoardItem[] }
  | { type: "put"; item: BoardItem }
  | { type: "remove"; id: string }
  | { type: "clear" | "undo" | "redo" };

const MAX_UNDO = 100;

export function boardReducer(state: BoardHistory, action: BoardAction): BoardHistory {
  const { past, items, future } = state;
  const change = (next: BoardItem[]) => ({ past: [...past, items].slice(-MAX_UNDO), items: next, future: [] });
  switch (action.type) {
    case "load":
      return { past: [], items: action.items, future: [] };
    case "put": {
      const exists = items.some(({ id }) => id === action.item.id);
      return change(exists ? items.map((item) => (item.id === action.item.id ? action.item : item)) : [...items, action.item]);
    }
    case "remove":
      return items.some(({ id }) => id === action.id) ? change(items.filter(({ id }) => id !== action.id)) : state;
    case "clear":
      return items.length > 0 ? change([]) : state;
    case "undo": {
      const previous = past.at(-1);
      return previous ? { past: past.slice(0, -1), items: previous, future: [items, ...future] } : state;
    }
    case "redo": {
      const [next, ...later] = future;
      return next ? { past: [...past, items], items: next, future: later } : state;
    }
  }
}
