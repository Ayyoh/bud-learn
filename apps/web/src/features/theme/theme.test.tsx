import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ThemeProvider } from "./theme";
import { ThemePicker } from "./theme-picker";

const isDark = () => document.documentElement.classList.contains("dark");
const renderPicker = () => render(<ThemeProvider><ThemePicker /></ThemeProvider>);

function setSystemDark(matches: boolean) {
  vi.stubGlobal("matchMedia", () => ({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
}

beforeEach(() => {
  localStorage.clear();
  setSystemDark(true);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("follows the system until the student chooses", () => {
  renderPicker();
  expect(isDark()).toBe(true);
});

it("applies a choice and remembers it", async () => {
  const { unmount } = renderPicker();
  await userEvent.click(screen.getByLabelText("Light"));
  expect(isDark()).toBe(false);

  unmount();
  renderPicker();
  expect(isDark()).toBe(false);
  expect(screen.getByLabelText<HTMLInputElement>("Light").checked).toBe(true);
});
