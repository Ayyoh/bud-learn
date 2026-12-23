import type { Drawing } from "@budlearn/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { api } from "@/lib/api";
import { type BoardItem, boardReducer } from "./board";
import { drawingsQuery } from "./queries";

const AUTOSAVE_DELAY_MS = 1500;

interface Current {
  id: string;
  /** Content as last stored on the server; null for a new drawing that isn't stored yet. */
  stored: BoardItem[] | null;
}

const newDrawing = (): Current => ({ id: crypto.randomUUID(), stored: null });

/** "Drawing 3" when 1 and 2 are taken. */
export function nextName(drawings: Pick<Drawing, "name">[]): string {
  const taken = new Set(drawings.map(({ name }) => name));
  let number = 1;
  while (taken.has(`Drawing ${number}`)) number++;
  return `Drawing ${number}`;
}

/**
 * The open drawing and its saving. Changes save by themselves after a short pause, and before another
 * drawing opens. Keep this mounted above the window so closing the window or changing page loses nothing.
 */
export function useBoard() {
  const queryClient = useQueryClient();
  const [history, dispatch] = useReducer(boardReducer, { past: [], items: [], future: [] });
  const [current, setCurrent] = useState(newDrawing);
  const [saving, setSaving] = useState(false);
  /** True while another drawing opens or this one is deleted, when edits would land in the wrong place. */
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const inFlight = useRef<Promise<boolean>>(Promise.resolve(true));

  const { items } = history;
  const { id, stored } = current;
  const unsaved = stored ? items !== stored : items.length > 0;

  /** Saves run one after another, so an older version can't land on top of a newer one. */
  const save = useCallback((): Promise<boolean> => {
    if (!unsaved) return inFlight.current;
    const run = async () => {
      setSaving(true);
      try {
        const drawings = await queryClient.ensureQueryData(drawingsQuery);
        await api.saveDrawing(id, { name: nextName(drawings), items });
        setCurrent((latest) => (latest.id === id ? { id, stored: items } : latest));
        setError(undefined);
        await queryClient.invalidateQueries({ queryKey: drawingsQuery.queryKey });
        return true;
      } catch {
        setError("Couldn't save this drawing. Check your connection, then press Save.");
        return false;
      } finally {
        setSaving(false);
      }
    };
    inFlight.current = inFlight.current.then(run);
    return inFlight.current;
  }, [id, items, queryClient, unsaved]);

  useEffect(() => {
    if (!unsaved || busy) return;
    const timer = setTimeout(() => void save(), AUTOSAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [busy, save, unsaved]);

  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  function show(next: Current) {
    setCurrent(next);
    dispatch({ type: "load", items: next.stored ?? [] });
    setError(undefined);
  }

  async function exclusively(action: () => Promise<void>, failure: string) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
    } catch {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  return {
    items,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    dispatch,
    currentId: id,
    unsaved,
    saving,
    busy,
    error,
    save,
    /** Opens a drawing, or a blank board for null. Stays put if the current work can't be saved first. */
    open: (nextId: string | null) =>
      exclusively(async () => {
        if (nextId === id || !(await save())) return;
        if (nextId) show({ id: nextId, stored: (await api.getDrawing(nextId)).items });
        else show(newDrawing());
      }, "Couldn't open that drawing. Try again."),
    remove: (drawingId: string) =>
      exclusively(async () => {
        // A save finishing after the deletion would bring the drawing back.
        await inFlight.current;
        await api.deleteDrawing(drawingId);
        if (drawingId === id) show(newDrawing());
        await queryClient.invalidateQueries({ queryKey: drawingsQuery.queryKey });
      }, "Couldn't delete that drawing. Try again."),
  };
}

export type Board = ReturnType<typeof useBoard>;
