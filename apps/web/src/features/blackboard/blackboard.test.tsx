import type { BoardItem } from "@budlearn/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { Blackboard } from "./blackboard";
import { BOARD_COLOR } from "./board";
import { useBoard } from "./use-board";

/** Stands in for the server's drawings, newest first. */
let stored: { id: string; name: string; items: BoardItem[] }[] = [];
const updatedAt = "2026-01-01T00:00:00.000Z";

function Harness() {
  const board = useBoard();
  const [open, setOpen] = useState(true);
  return (
    <>
      <output data-testid="items">{JSON.stringify(board.items)}</output>
      <button type="button" onClick={() => setOpen(!open)}>
        Toggle
      </button>
      {open && <Blackboard board={board} front onActivate={() => {}} onClose={() => setOpen(false)} />}
    </>
  );
}
const renderBoard = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Harness />
    </QueryClientProvider>,
  );
const items = () => JSON.parse(screen.getByTestId("items").textContent ?? "") as BoardItem[];

beforeEach(() => {
  localStorage.clear();
  stored = [];
  // jsdom has no pointer events; they are mouse events with extra fields.
  vi.stubGlobal("PointerEvent", class extends MouseEvent {});
  Element.prototype.setPointerCapture = () => {};
  vi.spyOn(api, "listDrawings").mockImplementation(async () => stored.map(({ id, name }) => ({ id, name, updatedAt })));
  vi.spyOn(api, "getDrawing").mockImplementation(async (id) => {
    const found = stored.find((drawing) => drawing.id === id);
    if (!found) throw new Error("Not found");
    return { ...found, updatedAt };
  });
  vi.spyOn(api, "saveDrawing").mockImplementation(async (id, { name, items }) => {
    const saved = { id, name: stored.find((drawing) => drawing.id === id)?.name ?? name, items };
    stored = [saved, ...stored.filter((drawing) => drawing.id !== id)];
    return { id, name: saved.name, updatedAt };
  });
  vi.spyOn(api, "renameDrawing").mockImplementation(async (id, name) => {
    stored = stored.map((drawing) => (drawing.id === id ? { ...drawing, name } : drawing));
    return null;
  });
  vi.spyOn(api, "deleteDrawing").mockImplementation(async (id) => {
    stored = stored.filter((drawing) => drawing.id !== id);
    return null;
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const surface = () => screen.getByRole("img", { name: "Board" });
const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));
function drag(...points: [number, number][]) {
  const [first = [0, 0], ...rest] = points;
  fireEvent.pointerDown(surface(), { button: 0, clientX: first[0], clientY: first[1] });
  for (const [clientX, clientY] of rest) fireEvent.pointerMove(surface(), { clientX, clientY });
  fireEvent.pointerUp(surface());
}
const clickBoard = (clientX: number, clientY: number, target: Element = surface()) =>
  fireEvent.pointerDown(target, { button: 0, clientX, clientY });

it("draws in the chosen color and size, and keeps it when the window closes", async () => {
  renderBoard();
  await press("Yellow");
  await press("Large");
  drag([10, 10], [20, 20], [40, 20]);
  expect(items()).toMatchObject([
    { type: "stroke", color: "#fde047", width: 8, points: [[10, 10], [20, 20], [40, 20]] },
  ]);

  await press("Close blackboard");
  await press("Toggle");
  expect(surface().querySelectorAll("path")).toHaveLength(1);
});

it("types text, then edits and recolors it in place", async () => {
  renderBoard();
  await press("Type with keyboard");
  clickBoard(50, 50);
  await userEvent.type(screen.getByLabelText("Text on the board"), "x + 2{Enter}= 5");
  fireEvent.blur(screen.getByLabelText("Text on the board"));
  expect(items()).toMatchObject([{ type: "text", text: "x + 2\n= 5", x: 50 }]);

  clickBoard(55, 50, screen.getByText("x + 2"));
  const editor = screen.getByLabelText<HTMLTextAreaElement>("Text on the board");
  expect(editor.value).toBe("x + 2\n= 5");
  fireEvent.click(screen.getByRole("button", { name: "Red" }));
  fireEvent.blur(editor);
  expect(items()).toMatchObject([{ text: "x + 2\n= 5", color: "#fca5a5" }]);
});

it("leaves nothing behind when no text is typed", async () => {
  renderBoard();
  await press("Type with keyboard");
  clickBoard(50, 50);
  fireEvent.blur(screen.getByLabelText("Text on the board"));
  expect(items()).toEqual([]);
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Undo" }).disabled).toBe(true);
});

it("keeps only the ends of a straight line", async () => {
  renderBoard();
  await press("Straight line");
  drag([0, 0], [30, 80], [100, 0]);
  expect(items()).toMatchObject([{ points: [[0, 0], [100, 0]] }]);
});

it("undoes and redoes erasing and clearing", async () => {
  renderBoard();
  drag([0, 0], [50, 50]);
  await press("Eraser");
  drag([20, 20], [30, 30]);
  expect(items()).toMatchObject([{}, { color: BOARD_COLOR }]);

  await press("Clear board");
  expect(items()).toEqual([]);
  await press("Undo");
  await press("Undo");
  expect(items()).toHaveLength(1);
  await press("Redo");
  expect(items()).toHaveLength(2);
});

it("saves to the list, then opens a saved drawing", async () => {
  renderBoard();
  drag([0, 0], [50, 50]);
  await press("Save");
  await screen.findByRole("button", { name: "Drawing 1" });
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Saved" }).disabled).toBe(true);

  await press("New drawing");
  await waitFor(() => expect(items()).toEqual([]));
  drag([1, 1], [9, 9]);
  // Opening another drawing saves this one first.
  await press("Drawing 1");
  await waitFor(() => expect(items()).toMatchObject([{ points: [[0, 0], [50, 50]] }]));
  expect(stored.map(({ name }) => name)).toEqual(["Drawing 2", "Drawing 1"]);
  expect(stored[0]?.items).toMatchObject([{ points: [[1, 1], [9, 9]] }]);
});

it("saves by itself after a pause", async () => {
  vi.useFakeTimers();
  renderBoard();
  drag([0, 0], [50, 50]);
  await act(() => vi.advanceTimersByTimeAsync(1000));
  expect(stored).toEqual([]);
  await act(() => vi.advanceTimersByTimeAsync(1000));
  expect(stored).toHaveLength(1);
  await act(() => vi.advanceTimersByTimeAsync(10_000));
  expect(api.saveDrawing).toHaveBeenCalledTimes(1);
});

it("keeps the work on screen when it can't be saved", async () => {
  renderBoard();
  await screen.findByText("Your saved drawings will appear here.");
  vi.mocked(api.saveDrawing).mockRejectedValueOnce(new TypeError("Failed to fetch"));
  drag([0, 0], [50, 50]);
  await press("New drawing");
  await screen.findByText(/Couldn't save this drawing/);
  expect(items()).toHaveLength(1);

  await press("Save");
  await screen.findByRole("button", { name: "Drawing 1" });
  expect(screen.queryByRole("alert")).toBeNull();
});

it("renames and deletes drawings", async () => {
  renderBoard();
  drag([0, 0], [50, 50]);
  await press("Save");
  await userEvent.click(await screen.findByRole("button", { name: "Rename Drawing 1" }));
  const name = screen.getByLabelText("New name for Drawing 1");
  await userEvent.clear(name);
  await userEvent.type(name, "Triangles{Enter}");
  await userEvent.click(await screen.findByRole("button", { name: "Delete Triangles" }));
  await press("Delete");
  await waitFor(() => expect(stored).toEqual([]));
  await waitFor(() => expect(items()).toEqual([]));
});
