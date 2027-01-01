import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SortableList } from "./sortable-list";

/** jsdom has no pointer events and no layout, so every row is said to be 40px tall. */
class PointerEventStub extends MouseEvent {
  readonly isPrimary = true;
}
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  vi.stubGlobal("PointerEvent", PointerEventStub);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(40);
  vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (this: HTMLElement) {
    return [...(this.parentElement?.children ?? [])].indexOf(this) * 40;
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function show() {
  const [onSort, onOpen] = [vi.fn(), vi.fn()];
  render(
    <SortableList label="Things" items={[{ id: "a" }, { id: "b" }, { id: "c" }]} nameOf={({ id }) => id} onSort={onSort} failed={false} className="" liftedClassName="">
      {({ id }) => <button onClick={onOpen}>{id}</button>}
    </SortableList>,
  );
  return { onSort, onOpen };
}
const item = (name: string) => screen.getByRole("button", { name });
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const press = (name: string) => fireEvent.pointerDown(item(name), { button: 0, clientY: 100 });
const moveTo = (clientY: number) => fireEvent.pointerMove(window, { clientY });
const isFilling = (name: string) => item(name).parentElement?.querySelector(".animate-hold-across") !== null;
const isLifted = (name: string) => item(name).parentElement?.className.includes("animate-shake");

it("lifts an item held for a second, and sorts it where it is dropped without opening it", async () => {
  const { onSort, onOpen } = show();
  press("a");
  await wait(900);
  expect([isFilling("a"), isFilling("b"), isLifted("a")]).toEqual([true, false, false]);
  await wait(100);
  expect([isFilling("a"), isLifted("a")]).toEqual([false, true]);
  moveTo(180);
  // The others make room.
  expect(item("b").closest("li")?.style.transform).toBe("translate(0px, -40px)");
  fireEvent.pointerUp(window);
  fireEvent.click(item("a"), { detail: 1 });
  expect(onSort.mock.calls).toEqual([[["b", "c", "a"]]]);
  expect(onOpen).not.toHaveBeenCalled();
  expect(screen.getByRole("status").textContent).toBe("a moved to 3 of 3.");

  await wait(200);
  expect(item("a").closest("li")?.style.transform).toBe("");
  press("a");
  fireEvent.pointerUp(window);
  fireEvent.click(item("a"), { detail: 1 });
  expect(onOpen).toHaveBeenCalledOnce();
});

it("leaves the order alone after scrolling, Escape or a drop in the same place", async () => {
  const { onSort } = show();
  press("b");
  moveTo(120);
  expect(isFilling("b")).toBe(false);
  await wait(1500);
  expect(isLifted("b")).toBe(false);

  press("b");
  await wait(1000);
  moveTo(60);
  fireEvent.keyDown(window, { key: "Escape" });
  fireEvent.pointerUp(window);
  await wait(200);
  press("b");
  await wait(1000);
  moveTo(110);
  fireEvent.pointerUp(window);
  expect(onSort).not.toHaveBeenCalled();
});

it("sorts with the keyboard", () => {
  const { onSort } = show();
  fireEvent.keyDown(item("a"), { key: "ArrowUp", altKey: true });
  fireEvent.keyDown(item("a"), { key: "ArrowDown" });
  expect(onSort).not.toHaveBeenCalled();
  fireEvent.keyDown(item("b"), { key: "ArrowUp", altKey: true });
  expect(onSort).toHaveBeenCalledWith(["b", "a", "c"]);
});
