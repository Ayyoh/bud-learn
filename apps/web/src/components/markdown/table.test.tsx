import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { Markdown } from "./markdown";

const text = "| Section | Shown |\n| --- | --- |\n| Header | Name |";
const width = window.innerWidth;

afterEach(() => {
  cleanup();
  window.innerWidth = width;
});

it("opens a table over the screen with a tap on a phone, without the card around it noticing", async () => {
  window.innerWidth = 375;
  const user = userEvent.setup();
  const turnOver = vi.fn();
  render(
    <div onClick={turnOver}>
      <Markdown text={text} />
    </div>,
  );
  await user.click(screen.getByRole("cell", { name: "Header" }));
  expect(screen.getByRole("dialog", { name: "Table" }).querySelectorAll("td")).toHaveLength(2);
  await user.click(screen.getByRole("button", { name: "Zoom in" }));
  await user.click(screen.getByRole("button", { name: "Close table" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(turnOver).not.toHaveBeenCalled();
});

it("leaves a table alone when it is clicked on a computer", async () => {
  render(<Markdown text={text} />);
  await userEvent.click(screen.getByRole("cell", { name: "Header" }));
  expect(screen.queryByRole("dialog")).toBeNull();
});
