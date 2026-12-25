import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Calculator } from "./calculator";
import { evaluate, formatValue, withSeparators } from "./evaluate";
import { calculatorReducer, emptyCalculator, useCalculator } from "./use-calculator";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const solve = (expression: string) => {
  const result = evaluate(expression);
  return result.ok ? formatValue(result.value) : result.error;
};

it.each([
  ["2+3×4", "14"],
  ["(2+3)×4", "20"],
  ["10−4−3", "3"],
  ["100÷10÷5", "2"],
  ["0.1+0.2", "0.3"],
  ["−2^2", "−4"],
  ["2^3^2", "512"],
  ["2^−1", "0.5"],
  ["5×−3", "−15"],
  ["√9+1", "4"],
  ["2(3+4", "14"],
  ["200+10%", "220"],
  ["200−10%", "180"],
  ["200×10%", "20"],
  ["50%", "0.5"],
  ["0×−5", "0"],
  ["1e+21÷1e+20", "10"],
  ["5÷0", "Can't divide by zero"],
  ["0^−1", "Can't divide by zero"],
  ["√(2−3)", "No square root of a negative number"],
  ["(−8)^0.5", "Not a real number"],
  ["9^999", "The answer is too large"],
  ["5+", "Check the calculation"],
  ["()", "Check the calculation"],
  ["alert(1)", "Check the calculation"],
])("works out %s", (expression, expected) => {
  expect(solve(expression)).toBe(expected);
});

it("groups thousands for display", () => {
  expect(withSeparators("1234567.8912+100")).toBe("1,234,567.8912+100");
});

/** Presses each character in turn; "=" asks for the answer. */
const enter = (sequence: string) =>
  [...sequence].reduce(
    (state, key) => calculatorReducer(state, key === "=" ? { type: "equals" } : { type: "press", key }),
    emptyCalculator,
  );

it.each([
  ["5+×3", "5×3"],
  ["5×−+3", "5+3"],
  ["5+−3", "5−3"],
  ["×5", "5"],
  ["007", "7"],
  ["1.2.3", "1.23"],
  [".5", "0.5"],
  ["(5))", "(5)"],
  ["2+3=7", "7"],
  ["2+3=×4", "5×4"],
  ["2−7=^2=", "25"],
])("keeps the calculation sensible while typing %s", (sequence, expected) => {
  expect(enter(sequence).expression).toBe(expected);
});

it("puts a past answer into a waiting calculation", () => {
  expect(calculatorReducer(enter("2×"), { type: "reuse", result: "−5" }).expression).toBe("2×(−5)");
  expect(calculatorReducer(enter("12"), { type: "reuse", result: "7" }).expression).toBe("7");
});

function Harness() {
  return <Calculator calculator={useCalculator()} front onActivate={vi.fn()} onClose={vi.fn()} />;
}
const display = () => screen.getByLabelText("Calculation").textContent;

it("works from the keys, the keyboard and the history", () => {
  render(<Harness />);
  const body = screen.getByRole("group", { name: "Calculator keys" });
  expect(document.activeElement).toBe(body);

  fireEvent.click(screen.getByRole("button", { name: "8" }));
  fireEvent.click(screen.getByRole("button", { name: "Multiply" }));
  fireEvent.click(screen.getByRole("button", { name: "5" }));
  expect(screen.getByText("= 40")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Equals" }));
  expect(display()).toBe("40");

  for (const key of ["9", "/", "0", "Enter"]) fireEvent.keyDown(body, { key });
  expect(screen.getByRole("alert").textContent).toBe("Can't divide by zero");
  fireEvent.keyDown(body, { key: "Escape" });
  expect(display()).toBe("0");

  fireEvent.click(screen.getByRole("button", { name: "History" }));
  fireEvent.click(screen.getByRole("button", { name: /8×5/ }));
  expect(display()).toBe("40");
});
