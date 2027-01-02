import { type Battle, type BattleOutcome, rankOf } from "@budlearn/contracts";
import { Link } from "@tanstack/react-router";
import { Check, Swords, X } from "lucide-react";
import { use } from "react";
import { Button } from "@/components/ui/button";
import { ChallengeContext } from "@/features/friends";
import { RankEmblem } from "@/features/look";
import { cn } from "@/lib/utils";
import { outcomeNames, signed } from "./labels";

function reasonFor(outcome: BattleOutcome, cutShort: boolean): string {
  if (cutShort) return outcome === "win" ? "Your opponent left the battle." : "You left the battle.";
  return { win: "You scored more points.", loss: "Your opponent scored more points.", draw: "You both scored the same." }[outcome];
}

export function Result({ battle: { me, opponent, subject, rated, answers, rematch }, result }: { battle: Battle; result: NonNullable<Battle["result"]> }) {
  const challenge = use(ChallengeContext);
  const { outcome, mmrChange, cutShort } = result;
  const mmr = me.mmr + mmrChange;
  const [before, after] = [rankOf(me.mmr), rankOf(mmr)];
  return (
    <>
      <section role="status" className="flex flex-col items-center rounded-xl border bg-card px-5 py-8 text-center">
        <RankEmblem mmr={mmr} className="size-28 animate-in duration-500 fade-in zoom-in-50" />
        <h2 className="mt-4 text-3xl font-semibold">{outcomeNames[outcome]}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{reasonFor(outcome, cutShort)}</p>
        {rated ? (
          <p className="mt-4 font-medium tabular-nums">
            {signed(mmrChange)} MMR <span className="text-muted-foreground">· now {mmr.toLocaleString()}</span>
          </p>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">This one was for fun, so your MMR stays the same.</p>
        )}
        {after.step !== before.step && (
          <p className="mt-2 rounded-full border px-3 py-1 text-sm font-medium">
            {after.step > before.step ? "Rank up" : "Rank down"}: {after.name}
          </p>
        )}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {rematch && (
            <Button aria-haspopup="dialog" aria-label={`Rematch ${opponent?.name}`} onClick={() => challenge(rematch, subject)}>
              <Swords aria-hidden />
              Rematch
            </Button>
          )}
          <Button asChild variant={rematch ? "outline" : "default"}>
            <Link to="/battles">Back to battles</Link>
          </Button>
        </div>
      </section>
      {answers.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 font-medium">What you can learn from it</h2>
          <Answers answers={answers} />
        </section>
      )}
    </>
  );
}

/** Finished questions with the right answer and why it is right. */
function Answers({ answers }: { answers: Battle["answers"] }) {
  return (
    <ul className="space-y-3">
      {answers.map(({ prompt, response, correctAnswer, correct, explanation }) => (
        <li key={prompt} className="flex gap-3 rounded-xl border bg-card p-4">
          <span
            className={cn(
              "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full",
              correct ? "bg-primary text-primary-foreground" : "border border-destructive text-destructive",
            )}
          >
            {correct ? <Check aria-hidden className="size-3.5" /> : <X aria-hidden className="size-3.5" />}
            <span className="sr-only">{correct ? "Right" : "Wrong"}</span>
          </span>
          <div className="min-w-0 text-sm">
            <p className="font-medium">{prompt}</p>
            <p className="mt-1">
              Answer: <span className="font-medium">{correctAnswer}</span>
            </p>
            {!correct && <p className="text-muted-foreground">{response === null ? "You ran out of time." : `You chose: ${response}`}</p>}
            <p className="mt-2 text-muted-foreground">{explanation}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
