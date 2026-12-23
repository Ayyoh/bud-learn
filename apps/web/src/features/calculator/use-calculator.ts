import { type Dispatch, useReducer } from "react";
import { evaluate, formatValue } from "./evaluate";

export interface HistoryEntry {
  id: number;
  expression: string;
  result: string;
}

export interface CalculatorState {
  expression: string;
  /** The calculation whose answer is now showing. Typing a number next starts afresh. */
  answered: string | null;
  error: string | null;
  /** Newest first. */
  history: HistoryEntry[];
}

export type CalculatorAction =
  | { type: "press"; key: string }
  | { type: "equals" }
  | { type: "backspace" }
  | { type: "clear" }
  | { type: "reuse"; result: string }
  | { type: "clear-history" };

export interface Calculator {
  state: CalculatorState;
  dispatch: Dispatch<CalculatorAction>;
}

const MAX_LENGTH = 120;
const MAX_HISTORY = 50;

export const emptyCalculator: CalculatorState = { expression: "", answered: null, error: null, history: [] };

/** Adds a key to the calculation, or returns it unchanged when the key makes no sense there. */
function append(expression: string, key: string): string {
  const needsNumber = expression === "" || /[+−×÷^(√]$/.test(expression);
  if (/^[+×÷^]$/.test(key)) {
    // A second operator replaces the first.
    const base = expression.replace(/[+−×÷^]+$/, "");
    return base === "" || /[(√]$/.test(base) ? expression : base + key;
  }
  // Allowed after ×, ÷, ^ and (, where it makes the next number negative.
  if (key === "−") return expression.endsWith("√") ? expression : expression.replace(/[+−]$/, "") + key;
  if (key === "%") return needsNumber ? expression : expression + key;
  if (key === ")") {
    const open = expression.split("(").length - expression.split(")").length;
    return needsNumber || open <= 0 ? expression : expression + key;
  }
  const number = /[\d.]*$/.exec(expression)?.[0] ?? "";
  if (key === ".") return number.includes(".") ? expression : expression + (number ? "." : "0.");
  if (/^\d$/.test(key) && number === "0") return expression.slice(0, -1) + key;
  return expression + key;
}

export function calculatorReducer(state: CalculatorState, action: CalculatorAction): CalculatorState {
  const { expression, answered } = state;
  switch (action.type) {
    case "press": {
      let start = expression;
      if (answered !== null) {
        const continues = /^[+−×÷^%]$/.test(action.key);
        // In brackets, so squaring an answer of −5 gives 25.
        const bracketed = expression.startsWith("−") && /^[\^%]$/.test(action.key);
        start = continues ? (bracketed ? `(${expression})` : expression) : "";
      }
      const next = append(start, action.key);
      if (next.length > MAX_LENGTH) return state;
      return { ...state, expression: next, answered: null, error: null };
    }
    case "equals": {
      if (expression === "" || answered !== null) return state;
      const evaluation = evaluate(expression);
      if (!evaluation.ok) return { ...state, error: evaluation.error };
      const result = formatValue(evaluation.value);
      const entry = { id: (state.history[0]?.id ?? 0) + 1, expression, result };
      return {
        expression: result,
        answered: expression,
        error: null,
        // A number on its own isn't worth remembering.
        history: /^[\d.]+$/.test(expression) ? state.history : [entry, ...state.history].slice(0, MAX_HISTORY),
      };
    }
    case "backspace":
      return { ...state, expression: expression.slice(0, -1), answered: null, error: null };
    case "clear":
      return { ...state, expression: "", answered: null, error: null };
    case "reuse": {
      // Joins a calculation that is waiting for a number; otherwise starts a new one.
      const waiting = answered === null && /[+−×÷^(√]$/.test(expression);
      const value = waiting && action.result.startsWith("−") ? `(${action.result})` : action.result;
      const next = waiting ? expression + value : value;
      return next.length > MAX_LENGTH ? state : { ...state, expression: next, answered: null, error: null };
    }
    case "clear-history":
      return { ...state, history: [] };
  }
}

export function useCalculator(): Calculator {
  const [state, dispatch] = useReducer(calculatorReducer, emptyCalculator);
  return { state, dispatch };
}
