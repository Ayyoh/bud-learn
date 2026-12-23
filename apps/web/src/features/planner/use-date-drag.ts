import { type MouseEvent, type PointerEvent, useCallback, useEffect, useRef, useState } from "react";

export const HOLD_MS = 2000;
/** A finger or mouse is never perfectly still, but moving further than this means scrolling or a change of mind. */
const HOLD_TOLERANCE_PX = 10;

export interface DateRange {
  start: string;
  end: string;
}

const rangeOf = (a: string, b: string): DateRange => (a <= b ? { start: a, end: b } : { start: b, end: a });
const dateAt = (element: Element | null) => element?.closest<HTMLElement>("[data-date]")?.dataset.date;

/**
 * Holding a day turns drag mode on, and from then on dragging across days picks a range of them. `range` is set for as
 * long as drag mode is on.
 */
export function useDateDrag(range: DateRange | null, onChange: (range: DateRange) => void, onPicked: () => void) {
  const [holding, setHolding] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const stop = useRef<() => void>(undefined);
  /** The click that ends a drag isn't a click on a day. */
  const ignoreClick = useRef(false);
  useEffect(() => () => stop.current?.(), []);

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    const anchor = dateAt(event.target as Element);
    if (!anchor || event.button !== 0 || !event.isPrimary) return;
    stop.current?.();
    ignoreClick.current = false;
    const { clientX, clientY } = event;
    let active = false;
    const begin = () => {
      active = true;
      ignoreClick.current = true;
      setHolding(null);
      setDragging(true);
      onChange(rangeOf(anchor, anchor));
    };

    const listeners = new AbortController();
    const { signal } = listeners;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      clearTimeout(timer);
      listeners.abort();
      setHolding(null);
      setDragging(false);
    };
    stop.current = finish;
    window.addEventListener(
      "pointermove",
      (move) => {
        if (active) {
          const date = dateAt(document.elementFromPoint(move.clientX, move.clientY));
          if (date) onChange(rangeOf(anchor, date));
        } else if (Math.hypot(move.clientX - clientX, move.clientY - clientY) > HOLD_TOLERANCE_PX) {
          finish();
        }
      },
      { signal },
    );
    const release = () => {
      finish();
      if (active) onPicked();
    };
    window.addEventListener("pointerup", release, { signal });
    window.addEventListener("pointercancel", finish, { signal });
    // Keeps a phone from scrolling the page while days are being picked.
    window.addEventListener("touchmove", (move) => active && move.preventDefault(), { signal, passive: false });

    if (range) {
      begin();
    } else {
      setHolding(anchor);
      timer = setTimeout(begin, HOLD_MS);
    }
  };

  /** True when a click only marks the end of a drag. */
  const isDragClick = useCallback((event: MouseEvent) => {
    // A click made with the keyboard has no drag before it.
    const ignored = ignoreClick.current && event.detail > 0;
    ignoreClick.current = false;
    return ignored;
  }, []);

  return { holding, dragging, isDragClick, onPointerDown };
}
