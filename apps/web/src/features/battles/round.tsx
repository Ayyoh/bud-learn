import { type Battle, BATTLE_QUESTIONS, QUESTION_SECONDS } from "@budlearn/contracts";
import { Check, X } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

interface QuestionProps {
  question: NonNullable<Battle["question"]>;
  /** The server's time. */
  now: number;
  /** An answer on its way to the server. */
  sending: string | null;
  opponent: string;
  onAnswer: (response: string) => void;
}

/** The question both players have in front of them. */
export function Question({ question: { position, prompt, options, closesAt, response }, now, sending, opponent, onAnswer }: QuestionProps) {
  const left = Math.max(0, Date.parse(closesAt) - now) / 1000;
  const chosen = response ?? sending;
  const heading = useRef<HTMLHeadingElement>(null);
  // Read out right away, and the next Tab reaches the first answer.
  useEffect(() => heading.current?.focus(), []);
  return (
    <section>
      <div className="flex items-center gap-3 text-sm text-muted-foreground tabular-nums">
        <span>
          {position + 1} of {BATTLE_QUESTIONS}
        </span>
        <span aria-hidden className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
          <span
            className={cn("block h-full rounded-full transition-[width] duration-200 ease-linear", left <= 5 ? "bg-destructive" : "bg-foreground")}
            style={{ width: `${Math.min(100, (left / QUESTION_SECONDS) * 100)}%` }}
          />
        </span>
        <span role="timer" className={cn("w-6 text-right font-medium", left <= 5 && "text-destructive")}>
          {Math.ceil(left)}
        </span>
      </div>
      <h2 ref={heading} tabIndex={-1} className="mt-5 text-xl font-semibold outline-none">
        {prompt}
      </h2>
      <Options>
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={chosen === option}
            disabled={chosen !== null || left <= 0}
            onClick={() => onAnswer(option)}
            className={cn(
              optionStyle,
              "transition-colors outline-none hover:border-foreground/40 hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none",
              chosen === option ? "border-foreground bg-accent" : "disabled:opacity-60",
            )}
          >
            {option}
          </button>
        ))}
      </Options>
      <p role="status" className="mt-4 min-h-5 text-sm text-muted-foreground">
        {response !== null ? `Answer sent. Waiting for ${opponent}…` : left <= 0 && "Time's up"}
      </p>
    </section>
  );
}

const optionStyle = "flex min-h-14 items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 text-left font-medium";
const Options = ({ children }: { children: ReactNode }) => <div className="mt-5 grid gap-2.5 sm:grid-cols-2">{children}</div>;

/** How the last question went, until the next one opens for both. */
export function Reveal({ answer, number, seconds }: { answer: Battle["answers"][number]; number: number; seconds: number }) {
  const { prompt, options, response, correctAnswer, correct, explanation, points } = answer;
  return (
    <section>
      <div className="flex items-center justify-between gap-3 text-sm">
        <p role="status" className="font-medium">
          {correct ? `Right! +${points} points` : response === null ? "Time's up" : "Not quite"}
        </p>
        <p className="text-muted-foreground tabular-nums">
          {number < BATTLE_QUESTIONS ? `Next question in ${seconds}` : "Adding up the points…"}
        </p>
      </div>
      <h2 className="mt-5 text-xl font-semibold">{prompt}</h2>
      <Options>
        {options.map((option) => {
          const isRight = option === correctAnswer;
          const isWrong = option === response && !correct;
          return (
            <p
              key={option}
              className={cn(
                optionStyle,
                isRight ? "border-foreground bg-accent" : isWrong ? "border-destructive text-destructive" : "opacity-60",
              )}
            >
              {option}
              {isRight && <Check aria-label="Right answer" className="size-5 shrink-0" />}
              {isWrong && <X aria-label="Your answer" className="size-5 shrink-0" />}
            </p>
          );
        })}
      </Options>
      <p className="mt-4 text-sm text-muted-foreground">{explanation}</p>
    </section>
  );
}
