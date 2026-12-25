import { type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export const LIFT_MS = 1000;
/** A finger or mouse is never perfectly still, but moving further than this means scrolling or a change of mind. */
const HOLD_TOLERANCE_PX = 10;
const SETTLE_MS = 200;
/** Dragging this close to the top or bottom of the screen scrolls the page. */
const SCROLL_EDGE_PX = 64;
const SCROLL_STEP_PX = 10;

interface Slot {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Drag<T> {
  /** The items as they were when the drag began. Updates from the server wait until it is over. */
  items: T[];
  /** Where each of them was. */
  slots: Slot[];
  from: number;
  to: number;
  x: number;
  y: number;
  /** Let go, and sliding into place. */
  settling: boolean;
}

interface SortableListProps<T> {
  label: string;
  items: T[];
  nameOf: (item: T) => string;
  onSort: (ids: string[]) => void;
  /** The last sort couldn't be saved. */
  failed: boolean;
  className: string;
  /** Added to an item for as long as it is lifted. */
  liftedClassName: string;
  /** Shown first, and not sortable. */
  before?: ReactNode;
  children: (item: T) => ReactNode;
}

function move<T>(items: T[], from: number, to: number): T[] {
  const moved = [...items];
  moved.splice(to, 0, ...moved.splice(from, 1));
  return moved;
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/** The place whose middle is closest to the middle of the dragged item. */
function nearestSlot(slots: Slot[], from: number, x: number, y: number): number {
  const start = slots[from];
  if (!start) return from;
  const distance = (slot: Slot) =>
    Math.hypot(
      slot.x + slot.width / 2 - (start.x + start.width / 2 + x),
      slot.y + slot.height / 2 - (start.y + start.height / 2 + y),
    );
  return slots.reduce((best, slot, index) => (distance(slot) < distance(slots[best] ?? slot) ? index : best), from);
}

/** A list or grid that students sort by holding an item until it lifts, then dragging it. */
export function SortableList<T extends { id: string }>(props: SortableListProps<T>) {
  const { label, items, nameOf, onSort, failed, className, liftedClassName, before, children } = props;
  const [drag, setDrag] = useState<Drag<T> | null>(null);
  /** The item being held, until it lifts. */
  const [held, setHeld] = useState<string | null>(null);
  const holding = useRef(false);
  const [announcement, setAnnouncement] = useState("");
  const list = useRef<HTMLUListElement>(null);
  const stop = useRef<() => void>(undefined);
  /** The click that ends a drag doesn't open the item. */
  const ignoreClick = useRef(false);
  const hintId = useId();
  useEffect(() => () => stop.current?.(), []);

  function sort(sorted: T[], item: T, to: number) {
    onSort(sorted.map(({ id }) => id));
    setAnnouncement(`${nameOf(item)} moved to ${to + 1} of ${sorted.length}.`);
  }

  function handlePointerDown(event: PointerEvent<HTMLElement>, from: number) {
    if (event.button !== 0 || !event.isPrimary || drag || items.length < 2) return;
    stop.current?.();
    ignoreClick.current = false;
    holding.current = true;
    setHeld(items[from]?.id ?? null);
    const pointer = { x: event.clientX, y: event.clientY };
    const start = { x: event.clientX + window.scrollX, y: event.clientY + window.scrollY };
    const listeners = new AbortController();
    const { signal } = listeners;
    let timer: ReturnType<typeof setTimeout>;
    let frame = 0;
    let current: Drag<T> | null = null;
    const show = (next: Drag<T> | null) => {
      current = next;
      setDrag(next);
    };

    const finish = () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      listeners.abort();
      holding.current = false;
      setHeld(null);
    };
    stop.current = finish;

    const follow = () => {
      if (!current) return;
      const { slots } = current;
      const home = slots[from];
      if (!home) return;
      // Kept inside the list, so the page never grows around it.
      const within = (value: number, at: number, places: number[]) =>
        clamp(value, Math.min(...places) - at, Math.max(...places) - at);
      const x = within(pointer.x + window.scrollX - start.x, home.x, slots.map((slot) => slot.x));
      const y = within(pointer.y + window.scrollY - start.y, home.y, slots.map((slot) => slot.y));
      show({ ...current, x, y, to: nearestSlot(slots, from, x, y) });
    };
    const scrollAtEdges = () => {
      if (pointer.y < SCROLL_EDGE_PX) window.scrollBy(0, -SCROLL_STEP_PX);
      else if (pointer.y > window.innerHeight - SCROLL_EDGE_PX) window.scrollBy(0, SCROLL_STEP_PX);
      frame = requestAnimationFrame(scrollAtEdges);
    };
    const lift = () => {
      const elements = [...(list.current?.querySelectorAll<HTMLElement>(":scope > [data-sortable]") ?? [])];
      const slots = elements.map(({ offsetLeft, offsetTop, offsetWidth, offsetHeight }) => ({
        x: offsetLeft,
        y: offsetTop,
        width: offsetWidth,
        height: offsetHeight,
      }));
      if (slots.length !== items.length) return finish();
      ignoreClick.current = true;
      setHeld(null);
      show({ items, slots, from, to: from, x: 0, y: 0, settling: false });
      frame = requestAnimationFrame(scrollAtEdges);
    };
    /** Slides the item into the place it was dropped at, or back to where it came from. */
    const settle = (keep: boolean) => {
      finish();
      if (!current) return;
      const to = keep ? current.to : from;
      const [home, target] = [current.slots[from], current.slots[to]];
      if (!home || !target) return setDrag(null);
      show({ ...current, to, x: target.x - home.x, y: target.y - home.y, settling: true });
      timer = setTimeout(() => setDrag(null), SETTLE_MS);
      stop.current = () => clearTimeout(timer);
      const item = current.items[from];
      if (item && to !== from) sort(move(current.items, from, to), item, to);
    };

    timer = setTimeout(lift, LIFT_MS);
    window.addEventListener(
      "pointermove",
      (moved) => {
        const distance = Math.hypot(moved.clientX - pointer.x, moved.clientY - pointer.y);
        if (current) {
          pointer.x = moved.clientX;
          pointer.y = moved.clientY;
          follow();
        } else if (distance > HOLD_TOLERANCE_PX) {
          finish();
        }
      },
      { signal },
    );
    window.addEventListener("scroll", follow, { signal });
    window.addEventListener("pointerup", () => settle(true), { signal });
    window.addEventListener("pointercancel", () => settle(false), { signal });
    window.addEventListener("keydown", (key) => key.key === "Escape" && settle(false), { signal });
    // Keeps a phone from scrolling the page while an item is being dragged.
    window.addEventListener("touchmove", (touch) => current && touch.preventDefault(), { signal, passive: false });
  }

  function handleClick(event: MouseEvent) {
    // A click made with the keyboard has no drag before it.
    if (ignoreClick.current && event.detail > 0) {
      event.preventDefault();
      event.stopPropagation();
    }
    ignoreClick.current = false;
  }

  function handleKeyDown(event: KeyboardEvent, from: number) {
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!event.altKey || !step || drag) return;
    event.preventDefault();
    const [item, to] = [items[from], from + step];
    if (item && to >= 0 && to < items.length) sort(move(items, from, to), item, to);
  }

  /** How far an item stands from its own place while another is dragged past it. */
  function shiftOf(index: number): { x: number; y: number } | null {
    if (!drag) return null;
    const { slots, from, to } = drag;
    if (index === from) return { x: drag.x, y: drag.y };
    const step = index > from && index <= to ? -1 : index < from && index >= to ? 1 : 0;
    const [home, target] = [slots[index], slots[index + step]];
    return home && target ? { x: target.x - home.x, y: target.y - home.y } : null;
  }

  return (
    <>
      <ul ref={list} aria-label={label} aria-describedby={items.length > 1 ? hintId : undefined} className={className}>
        {before}
        {(drag?.items ?? items).map((item, index) => {
          const shift = shiftOf(index);
          const lifted = drag?.from === index;
          return (
            <li
              key={item.id}
              data-sortable
              style={shift ? { transform: `translate(${shift.x}px, ${shift.y}px)` } : undefined}
              className={cn(
                "select-none [-webkit-touch-callout:none]",
                drag && (!lifted || drag.settling) && "transition-transform duration-200",
                lifted && "relative z-10 cursor-grabbing",
              )}
              onPointerDown={(event) => handlePointerDown(event, index)}
              onClickCapture={handleClick}
              onKeyDown={(event) => handleKeyDown(event, index)}
              // Links would otherwise be dragged by the browser, or open a menu when held on a phone.
              onDragStart={(event) => event.preventDefault()}
              onContextMenu={(event) => holding.current && event.preventDefault()}
            >
              <div
                className={cn(
                  "relative h-full transition-[scale,box-shadow] duration-200",
                  // Presses in slowly while held, then springs up once lifted. The delay keeps clicks from showing it.
                  held === item.id && "scale-97 delay-150 duration-850 motion-reduce:scale-100",
                  lifted && liftedClassName,
                  lifted && !drag.settling && "pointer-events-none scale-105 animate-shake shadow-xl motion-reduce:animate-none",
                )}
              >
                {children(item)}
                {held === item.id && (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-0 animate-hold-across rounded-[inherit] bg-foreground/15"
                  />
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {items.length > 1 && (
        <p className="mt-2 text-xs text-muted-foreground">
          Hold for 1 second, then drag to sort.
          <span id={hintId} className="sr-only">
            Hold an item for 1 second to drag it, or press Alt with the up or down arrow to move it.
          </span>
        </p>
      )}
      {failed && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          Couldn't save the new order. Try again.
        </p>
      )}
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </>
  );
}
