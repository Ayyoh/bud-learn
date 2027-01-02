import { XP } from "@budlearn/contracts";
import { Link } from "@tanstack/react-router";
import { Check, Play, Sparkles } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Bud } from "@/features/look";
import { cn } from "@/lib/utils";
import { Hill } from "./hill";
import { bigButton } from "./styles";

const QUESTION = "Quick one! Which gas do plants take in to make their food?";
const RIGHT = "Carbon dioxide";
/** Like the tutor, Bud gives a hint instead of the answer. */
const replies: Record<string, string> = {
  Oxygen: "So close! Oxygen is what plants give back. Which gas do you breathe out?",
  [RIGHT]: "Yes! Carbon dioxide goes in, oxygen comes out. Look, you made me grow!",
  Helium: "That one's for balloons! Think of the gas you breathe out.",
};

/** Bud in the middle, asking the first question right away. */
export function Hero() {
  const [picked, setPicked] = useState<string | null>(null);
  const solved = picked === RIGHT;
  return (
    <section className="relative pt-12 sm:pt-16">
      <div className="mx-auto max-w-3xl px-5 text-center">
        <h1 className="text-4xl font-extrabold tracking-tight text-balance sm:text-6xl">
          Meet Bud, your <span className="text-primary">buddy for smarter learning</span>
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-lg text-pretty text-muted-foreground">
          BudLearn is an AI tutor that explains things your way, turns your notes into quizzes, and knows what you still need to practice.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Button asChild className={bigButton}>
            <Link to="/sign-up">Start learning</Link>
          </Button>
          <Button asChild variant="outline" className={cn(bigButton, "border-b-input")}>
            <a href="#video">
              <Play aria-hidden className="fill-current" />
              Watch the video
            </a>
          </Button>
        </div>
      </div>

      <div className="relative mt-10 pb-10 lg:mt-2">
        <Hill className="absolute inset-x-0 -bottom-px h-44 max-lg:h-72" />
        <div className="relative mx-auto grid max-w-5xl items-center justify-items-center gap-6 px-5 lg:grid-cols-[1fr_auto_1fr] lg:gap-10">
          <p
            role="status"
            className="relative max-w-72 rounded-2xl border-2 bg-card px-5 py-4 font-medium shadow-sm before:absolute before:size-4 before:rotate-45 before:border-border before:bg-card max-lg:before:-bottom-[9px] max-lg:before:left-1/2 max-lg:before:-translate-x-1/2 max-lg:before:border-r-2 max-lg:before:border-b-2 lg:mb-32 lg:justify-self-end lg:before:top-1/2 lg:before:-right-[9px] lg:before:-translate-y-1/2 lg:before:border-t-2 lg:before:border-r-2"
          >
            {picked ? replies[picked] : QUESTION}
            {solved && (
              <span className="mt-2 flex w-fit animate-in items-center gap-1.5 text-sm font-semibold text-xp zoom-in-75 fade-in">
                <Sparkles aria-hidden className="size-4" />+{XP.rightAnswer} XP
              </span>
            )}
          </p>
          <Bud level={solved ? 3 : 1} mood={solved ? "cheering" : "happy"} className="h-60 sm:h-80 lg:h-104" />
          <div role="group" aria-label="Your answer" className="grid w-full max-w-64 gap-2.5 lg:mb-32 lg:justify-self-start">
            {Object.keys(replies).map((answer) => {
              const right = solved && answer === RIGHT;
              return (
                <Button
                  key={answer}
                  variant="outline"
                  disabled={solved}
                  aria-pressed={picked === answer}
                  onClick={() => setPicked(answer)}
                  className={cn(
                    bigButton,
                    "justify-between border-2 border-b-4 border-input bg-card px-5 dark:bg-card dark:hover:bg-accent",
                    picked === answer && !right && "border-destructive/60",
                    right && "border-primary bg-accent disabled:opacity-100 dark:bg-accent",
                  )}
                >
                  {answer}
                  {right && <Check aria-hidden className="text-primary" strokeWidth={3} />}
                </Button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
