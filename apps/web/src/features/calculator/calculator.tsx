import { Check, Copy, Delete, History, Trash2 } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { FloatingWindow, type WindowControls } from "@/components/floating-window";
import { Button } from "@/components/ui/button";
import type { WindowShape } from "@/components/window-rect";
import { cn } from "@/lib/utils";
import { evaluate, formatValue, withSeparators } from "./evaluate";
import type { Calculator as CalculatorModel, CalculatorAction } from "./use-calculator";

const windowShape: WindowShape = {
  minSize: { width: 260, height: 380 },
  startSize: { width: 320, height: 500 },
  startCorner: "bottom-right",
};

interface Key {
  label: string;
  face: ReactNode;
  action: CalculatorAction;
  look?: "operator" | "equals";
  wide?: boolean;
}

const press = (key: string): CalculatorAction => ({ type: "press", key });
const digit = (key: string): Key => ({ label: key, face: key, action: press(key) });
const operator = (key: string, label: string, face: ReactNode = key): Key => ({
  label,
  face,
  action: press(key),
  look: "operator",
});

const keys: Key[] = [
  { label: "Clear", face: "C", action: { type: "clear" }, look: "operator" },
  operator("(", "Open bracket"),
  operator(")", "Close bracket"),
  { label: "Backspace", face: <Delete aria-hidden className="size-[1.1em]" />, action: { type: "backspace" }, look: "operator" },
  operator("√", "Square root"),
  operator("^", "Power", <span>x<sup>y</sup></span>),
  operator("%", "Percent"),
  operator("÷", "Divide"),
  ...["7", "8", "9"].map(digit),
  operator("×", "Multiply"),
  ...["4", "5", "6"].map(digit),
  operator("−", "Subtract"),
  ...["1", "2", "3"].map(digit),
  operator("+", "Add"),
  { ...digit("0"), wide: true },
  { label: "Decimal point", face: ".", action: press(".") },
  { label: "Equals", face: "=", action: { type: "equals" }, look: "equals" },
];

/** Keyboard keys that differ from what the calculator shows. */
const typed: Record<string, CalculatorAction> = {
  "-": press("−"),
  "*": press("×"),
  x: press("×"),
  "/": press("÷"),
  "=": { type: "equals" },
  Enter: { type: "equals" },
  Backspace: { type: "backspace" },
  Delete: { type: "clear" },
  Escape: { type: "clear" },
};

export function Calculator({ calculator, ...controls }: { calculator: CalculatorModel } & WindowControls) {
  const { state, dispatch } = calculator;
  const { expression, answered, error, history } = state;
  const [showHistory, setShowHistory] = useState(false);
  const [copied, setCopied] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const display = useRef<HTMLOutputElement>(null);

  // Ready for typing as soon as it opens.
  useEffect(() => body.current?.focus(), []);
  // A long calculation keeps its newest part in view.
  useEffect(() => {
    if (display.current) display.current.scrollLeft = display.current.scrollWidth;
  }, [expression]);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  const evaluation = evaluate(expression);
  const answer = evaluation.ok ? formatValue(evaluation.value) : null;
  const preview = answered === null && answer !== null && !/^[\d.]*$/.test(expression) ? answer : null;

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    // Enter still presses a button reached with Tab.
    if (event.key === "Enter" && event.target !== event.currentTarget) return;
    const action = typed[event.key] ?? (/^[\d.+^%()]$/.test(event.key) ? press(event.key) : null);
    if (!action) return;
    event.preventDefault();
    dispatch(action);
  }

  async function copy() {
    if (answer === null) return;
    try {
      await navigator.clipboard.writeText(answer.replaceAll("−", "-"));
      setCopied(true);
    } catch {
      // The browser refused; the button simply doesn't confirm.
    }
  }

  return (
    <FloatingWindow title="Calculator" shape={windowShape} {...controls}>
      <div
        ref={body}
        role="group"
        aria-label="Calculator keys"
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        // Clicking a key leaves the focus here, so Enter afterwards means equals rather than that key again.
        onMouseDown={(event) => {
          event.preventDefault();
          body.current?.focus();
        }}
        className="flex min-h-0 flex-1 flex-col gap-2 p-3 outline-none"
      >
        <div className="flex items-center gap-1">
          <p className="mr-auto min-w-0 truncate text-sm text-muted-foreground">
            {answered !== null && `${withSeparators(answered)} =`}
          </p>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={copied ? "Copied" : "Copy answer"}
            title="Copy answer"
            disabled={answer === null}
            onClick={copy}
          >
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          </Button>
          <Button
            variant={showHistory ? "secondary" : "ghost"}
            size="icon-sm"
            aria-label="History"
            title="History"
            aria-pressed={showHistory}
            onClick={() => setShowHistory(!showHistory)}
          >
            <History aria-hidden />
          </Button>
        </div>
        <output
          ref={display}
          aria-label="Calculation"
          className="block shrink-0 overflow-x-auto text-right text-3xl font-medium whitespace-nowrap tabular-nums [scrollbar-width:none]"
        >
          {withSeparators(expression) || "0"}
        </output>
        <p
          role={error ? "alert" : undefined}
          className={cn("h-5 truncate text-right text-sm", error ? "text-destructive" : "text-muted-foreground")}
        >
          {error ?? (preview !== null && `= ${withSeparators(preview)}`)}
        </p>
        {showHistory ? (
          <div className="flex min-h-0 flex-1 flex-col border-t pt-2">
            {history.length === 0 ? (
              <p className="m-auto text-sm text-muted-foreground">Your calculations will appear here.</p>
            ) : (
              <>
                <ul aria-label="Past calculations" className="min-h-0 flex-1 overflow-y-auto">
                  {history.map((entry) => (
                    <li key={entry.id}>
                      <button
                        type="button"
                        title="Use this answer"
                        onClick={() => {
                          dispatch({ type: "reuse", result: entry.result });
                          setShowHistory(false);
                          body.current?.focus();
                        }}
                        className="w-full rounded-md px-2 py-1.5 text-right break-all outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
                      >
                        <span className="block text-xs text-muted-foreground">{withSeparators(entry.expression)} =</span>
                        <span className="block tabular-nums">{withSeparators(entry.result)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                <Button variant="ghost" size="sm" onClick={() => dispatch({ type: "clear-history" })}>
                  <Trash2 aria-hidden />
                  Clear history
                </Button>
              </>
            )}
          </div>
        ) : (
          // The keys and their labels grow with the window.
          <div className="min-h-0 flex-1 [container-type:size]">
            <div className="grid h-full grid-cols-4 grid-rows-6 gap-1.5 text-[clamp(1rem,6cqmin,2rem)]">
              {keys.map(({ label, face, action, look, wide }) => (
                <button
                  key={label}
                  type="button"
                  aria-label={label}
                  onClick={() => dispatch(action)}
                  className={cn(
                    "flex min-h-0 touch-manipulation items-center justify-center rounded-lg border transition-colors outline-none select-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 active:bg-accent/60",
                    look === "operator" && "border-transparent bg-muted",
                    look === "equals" && "border-transparent bg-primary text-primary-foreground hover:bg-primary/85 active:bg-primary/70",
                    wide && "col-span-2",
                  )}
                >
                  {face}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </FloatingWindow>
  );
}
