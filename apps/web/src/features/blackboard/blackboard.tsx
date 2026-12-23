import { Eraser, type LucideIcon, Minus, PanelLeft, Pencil, Redo2, Save, Trash2, Type, Undo2 } from "lucide-react";
import { type KeyboardEvent, memo, type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { FloatingWindow, type WindowControls } from "@/components/floating-window";
import { Button } from "@/components/ui/button";
import type { WindowShape } from "@/components/window-rect";
import { cn } from "@/lib/utils";
import {
  BASELINE,
  BOARD_COLOR,
  type BoardItem,
  type BoardSize,
  chalkColors,
  contentSize,
  LINE_HEIGHT,
  type Point,
  type Stroke,
  sizes,
  strokePath,
} from "./board";
import { DrawingList } from "./drawing-list";
import type { Board } from "./use-board";

type Tool = "draw" | "line" | "type" | "erase";

const tools: { value: Tool; label: string; icon: LucideIcon }[] = [
  { value: "draw", label: "Draw with mouse", icon: Pencil },
  { value: "type", label: "Type with keyboard", icon: Type },
  { value: "line", label: "Straight line", icon: Minus },
  { value: "erase", label: "Eraser", icon: Eraser },
];
const cursors: Record<Tool, string> = {
  draw: "cursor-crosshair",
  line: "cursor-crosshair",
  erase: "cursor-cell",
  type: "cursor-text",
};

const windowShape: WindowShape = {
  minSize: { width: 320, height: 280 },
  startSize: { width: 760, height: 480 },
  startCorner: "top-right",
};

/** Below this page width the list would leave too little room to draw, so it starts closed. */
const LIST_MIN_PAGE_WIDTH = 640;

/** Points closer than this add size without adding detail. */
const MIN_POINT_GAP = 1.5;

interface Draft {
  id: string;
  x: number;
  y: number;
  text: string;
}

const Item = memo(function Item({ item, editable }: { item: BoardItem; editable: boolean }) {
  if (item.type === "stroke") {
    return (
      <path
        d={strokePath(item.points)}
        stroke={item.color}
        strokeWidth={item.width}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        pointerEvents="none"
      />
    );
  }
  return (
    <text
      data-item={item.id}
      fill={item.color}
      fontSize={item.size}
      pointerEvents={editable ? "bounding-box" : "none"}
      className="whitespace-pre select-none"
    >
      {item.text.split("\n").map((line, index) => (
        <tspan key={index} x={item.x} y={item.y + item.size * (BASELINE + index * LINE_HEIGHT)}>
          {line}
        </tspan>
      ))}
    </text>
  );
});

export function Blackboard({ board, ...controls }: { board: Board } & WindowControls) {
  const { items, dispatch } = board;
  const [tool, setTool] = useState<Tool>("draw");
  const [color, setColor] = useState<string>(chalkColors[0].value);
  const [size, setSize] = useState<BoardSize>(sizes[1]);
  const [stroke, setStroke] = useState<Stroke | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [listOpen, setListOpen] = useState(() => window.innerWidth >= LIST_MIN_PAGE_WIDTH);
  const surface = useRef<SVGSVGElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const extent = contentSize(items);

  const draftId = draft?.id;
  useEffect(() => {
    if (draftId) editor.current?.focus();
  }, [draftId]);

  function pointAt(event: { clientX: number; clientY: number }): Point {
    const bounds = surface.current?.getBoundingClientRect();
    const round = (value: number) => Math.round(value * 10) / 10;
    return [round(event.clientX - (bounds?.left ?? 0)), round(event.clientY - (bounds?.top ?? 0))];
  }

  function handlePointerDown(event: PointerEvent<SVGSVGElement>) {
    // While typing, a click on the board only finishes the text: the editor saves when it loses focus.
    if (event.button !== 0 || stroke || draft || board.busy) return;
    const [x, y] = pointAt(event);
    if (tool === "type") {
      event.preventDefault();
      const id = (event.target as Element).closest("[data-item]")?.getAttribute("data-item");
      const existing = items.find((item) => item.id === id);
      if (existing?.type === "text") {
        setColor(existing.color);
        setSize(sizes.find(({ text }) => text === existing.size) ?? size);
        setDraft(existing);
      } else {
        setDraft({ id: crypto.randomUUID(), x, y: Math.max(0, y - size.text / 2), text: "" });
      }
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    setStroke({
      id: crypto.randomUUID(),
      type: "stroke",
      points: [[x, y]],
      color: tool === "erase" ? BOARD_COLOR : color,
      width: tool === "erase" ? size.eraser : size.line,
    });
  }

  function handlePointerMove(event: PointerEvent<SVGSVGElement>) {
    if (!stroke) return;
    // Fast movement arrives as one event holding several positions.
    const positions = event.nativeEvent.getCoalescedEvents?.() ?? [];
    const points = (positions.length > 0 ? positions : [event]).map(pointAt);
    setStroke((current) => {
      const start = current?.points[0];
      const end = points.at(-1);
      if (!current || !start || !end) return current;
      if (tool === "line") return { ...current, points: [start, end] };
      const next = [...current.points];
      for (const point of points) {
        const last = next.at(-1);
        if (!last || Math.hypot(point[0] - last[0], point[1] - last[1]) >= MIN_POINT_GAP) next.push(point);
      }
      return { ...current, points: next };
    });
  }

  function finishStroke() {
    if (stroke) dispatch({ type: "put", item: stroke });
    setStroke(null);
  }

  function finishText() {
    if (!draft) return;
    const { id, x, y } = draft;
    const text = draft.text.trimEnd();
    const existing = items.find((item) => item.id === id);
    if (!text) dispatch({ type: "remove", id });
    else if (
      existing?.type !== "text" ||
      existing.text !== text ||
      existing.color !== color ||
      existing.size !== size.text
    ) {
      dispatch({ type: "put", item: { id, type: "text", x, y, text, color, size: size.text } });
    }
    setDraft(null);
  }

  function handleKeyDown(event: KeyboardEvent) {
    // The text editor keeps its own undo.
    if (draft || !(event.ctrlKey || event.metaKey)) return;
    const key = event.key.toLowerCase();
    if (key !== "z" && key !== "y") return;
    event.preventDefault();
    dispatch({ type: key === "y" || event.shiftKey ? "redo" : "undo" });
  }

  return (
    <FloatingWindow title="Blackboard" shape={windowShape} {...controls}>
      <div className="flex min-h-0 flex-1 flex-col" onKeyDown={handleKeyDown}>
        <div role="toolbar" aria-label="Blackboard tools" className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b p-2">
          <Group label="Drawings">
            <ToolButton label="Saved drawings" pressed={listOpen} onClick={() => setListOpen(!listOpen)}>
              <PanelLeft aria-hidden />
            </ToolButton>
          </Group>
          <Group label="Tool">
            {tools.map(({ value, label, icon: Icon }) => (
              <ToolButton key={value} label={label} pressed={tool === value} onClick={() => setTool(value)}>
                <Icon aria-hidden />
              </ToolButton>
            ))}
          </Group>
          <Group label="Color" keepFocus>
            {chalkColors.map(({ name, value }) => (
              <ToolButton key={value} label={name} pressed={color === value} onClick={() => setColor(value)}>
                <span aria-hidden className="size-4 rounded-full border border-black/30" style={{ background: value }} />
              </ToolButton>
            ))}
          </Group>
          <Group label="Size" keepFocus>
            {sizes.map((option, index) => (
              <ToolButton
                key={option.name}
                label={option.name}
                pressed={size.name === option.name}
                onClick={() => setSize(option)}
              >
                <span aria-hidden className="rounded-full bg-current" style={{ width: 5 + index * 4, height: 5 + index * 4 }} />
              </ToolButton>
            ))}
          </Group>
          <Group label="Actions">
            <ToolButton label="Undo" disabled={!board.canUndo} onClick={() => dispatch({ type: "undo" })}>
              <Undo2 aria-hidden />
            </ToolButton>
            <ToolButton label="Redo" disabled={!board.canRedo} onClick={() => dispatch({ type: "redo" })}>
              <Redo2 aria-hidden />
            </ToolButton>
            <ToolButton label="Clear board" disabled={items.length === 0} onClick={() => dispatch({ type: "clear" })}>
              <Trash2 aria-hidden />
            </ToolButton>
          </Group>
          <Button
            variant="secondary"
            size="sm"
            className="ml-auto"
            disabled={!board.unsaved || board.saving || board.busy}
            onClick={() => void board.save()}
          >
            <Save aria-hidden />
            {board.saving ? "Saving…" : board.unsaved || items.length === 0 ? "Save" : "Saved"}
          </Button>
        </div>
        {board.error && (
          <p role="alert" className="border-b px-4 py-2 text-sm text-destructive">
            {board.error}
          </p>
        )}
        <div className="flex min-h-0 flex-1">
          {listOpen && <DrawingList board={board} />}
          <div className="min-w-0 flex-1 overflow-auto rounded-br-xl" style={{ background: BOARD_COLOR, colorScheme: "dark" }}>
            <div className="relative size-full" style={{ minWidth: extent.width, minHeight: extent.height }}>
              <svg
                ref={surface}
                role="img"
                aria-label="Board"
                className={cn("absolute inset-0 size-full touch-none", cursors[tool])}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={finishStroke}
                onPointerCancel={() => setStroke(null)}
              >
                {items.map((item) => item.id !== draft?.id && <Item key={item.id} item={item} editable={tool === "type"} />)}
                {stroke && <Item item={stroke} editable={false} />}
              </svg>
              {draft && (
                <textarea
                  ref={editor}
                  aria-label="Text on the board"
                  value={draft.text}
                  rows={draft.text.split("\n").length}
                  cols={Math.max(4, ...draft.text.split("\n").map(({ length }) => length + 1))}
                  spellCheck={false}
                  onChange={(event) => setDraft({ ...draft, text: event.target.value })}
                  onBlur={finishText}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") event.currentTarget.blur();
                  }}
                  className="absolute field-sizing-content resize-none overflow-hidden bg-transparent p-0 whitespace-pre outline-1 outline-offset-4 outline-white/40 outline-dashed"
                  style={{
                    left: draft.x,
                    top: draft.y,
                    color,
                    caretColor: color,
                    fontSize: size.text,
                    lineHeight: LINE_HEIGHT,
                  }}
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </FloatingWindow>
  );
}

function Group({ label, keepFocus, children }: { label: string; keepFocus?: boolean; children: ReactNode }) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex items-center"
      // Color and size apply to text being typed, so choosing one mustn't end the typing.
      onPointerDown={keepFocus ? (event) => event.preventDefault() : undefined}
      onMouseDown={keepFocus ? (event) => event.preventDefault() : undefined}
    >
      {children}
    </div>
  );
}

interface ToolButtonProps {
  label: string;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}

function ToolButton({ label, pressed, disabled, onClick, children }: ToolButtonProps) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(pressed && "bg-accent ring-1 ring-foreground/40 ring-inset dark:bg-accent")}
    >
      {children}
    </Button>
  );
}
