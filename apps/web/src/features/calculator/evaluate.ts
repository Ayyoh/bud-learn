export type Evaluation = { ok: true; value: number } | { ok: false; error: string };

class CalculationError extends Error {}

const TOKEN = /\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|[-+×÷^%()√]/gy;

interface Term {
  value: number;
  /** Written as a percentage, so "200 + 10%" can mean 10% of 200. */
  percent: boolean;
}

/** Works out a calculation such as "2×(3+4)". Brackets left open are closed at the end. */
export function evaluate(expression: string): Evaluation {
  const source = expression.replaceAll("−", "-");
  const tokens = source.match(TOKEN) ?? [];
  if (tokens.join("") !== source) return { ok: false, error: "Check the calculation" };
  let at = 0;

  const take = (...options: string[]) => {
    const token = tokens[at];
    if (token === undefined || !options.includes(token)) return null;
    at += 1;
    return token;
  };

  function sum(): number {
    let total = product().value;
    for (let sign = take("+", "-"); sign; sign = take("+", "-")) {
      const { value, percent } = product();
      const amount = percent ? total * value : value;
      total += sign === "+" ? amount : -amount;
    }
    return total;
  }

  function product(): Term {
    const first = signed();
    let { value, percent } = first;
    for (;;) {
      const operator = take("×", "÷");
      // "2(3)" and "2√9" multiply without a sign.
      if (!operator && !/^[\d.(√]/.test(tokens[at] ?? "")) return { value, percent };
      const right = signed().value;
      if (operator === "÷" && right === 0) throw new CalculationError("Can't divide by zero");
      value = operator === "÷" ? value / right : value * right;
      percent = false;
    }
  }

  function signed(): Term {
    if (take("-")) {
      const { value, percent } = signed();
      return { value: -value, percent };
    }
    return power();
  }

  // Binds tighter than a minus in front, so -2^2 is -4, and groups from the right, so 2^3^2 is 2^9.
  function power(): Term {
    const base = percentage();
    if (!take("^")) return base;
    const exponent = signed().value;
    if (base.value === 0 && exponent < 0) throw new CalculationError("Can't divide by zero");
    return { value: base.value ** exponent, percent: false };
  }

  function percentage(): Term {
    let value = single();
    let percent = false;
    while (take("%")) {
      value /= 100;
      percent = true;
    }
    return { value, percent };
  }

  function single(): number {
    if (take("√")) {
      const value = single();
      if (value < 0) throw new CalculationError("No square root of a negative number");
      return Math.sqrt(value);
    }
    if (take("(")) {
      const value = sum();
      if (!take(")") && at < tokens.length) throw new CalculationError("Check the calculation");
      return value;
    }
    const token = tokens[at];
    if (token === undefined || !/^[\d.]/.test(token)) throw new CalculationError("Check the calculation");
    at += 1;
    return Number(token);
  }

  try {
    const value = sum();
    if (at < tokens.length) return { ok: false, error: "Check the calculation" };
    if (Number.isNaN(value)) return { ok: false, error: "Not a real number" };
    if (!Number.isFinite(value)) return { ok: false, error: "The answer is too large" };
    return { ok: true, value };
  } catch (error) {
    if (error instanceof CalculationError) return { ok: false, error: error.message };
    throw error;
  }
}

/** Twelve digits hides binary rounding, so 0.1 + 0.2 shows as 0.3. */
export function formatValue(value: number): string {
  const rounded = Number(value.toPrecision(12));
  // Adding zero turns -0 into 0.
  return String(rounded + 0).replaceAll("-", "−");
}

/** Adds thousands separators, for display only. */
export function withSeparators(expression: string): string {
  return expression.replace(/(\d+)(\.\d*)?/g, (_, whole: string, fraction: string | undefined) => {
    return whole.replace(/\B(?=(\d{3})+$)/g, ",") + (fraction ?? "");
  });
}
