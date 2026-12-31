import { Bud, nextGrowth } from "@/features/look";
import { useBud } from "./use-bud";

function growthMessage(level: number): string {
  const next = nextGrowth(level);
  return next ? `Hee hee! I'll grow ${next.name} at level ${next.from}.` : "Hee hee! Look how much we've grown together.";
}

/** Bud, saying how today is going. Cheers when something is earned, or when touched. */
export function BudGreeting() {
  const bud = useBud();
  if (!bud) return null;
  const { level, mood, outfits, message, touched, touch } = bud;
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        aria-label="Say hi to Bud"
        onClick={touch}
        className="shrink-0 cursor-pointer rounded-xl pt-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Bud level={level} mood={mood} outfits={outfits} className="h-28" />
      </button>
      <p
        role="status"
        className="relative max-w-60 rounded-xl border bg-card px-3.5 py-2.5 text-sm before:absolute before:top-1/2 before:-left-[5px] before:size-2 before:-translate-y-1/2 before:rotate-45 before:border-b before:border-l before:bg-card"
      >
        {touched ? growthMessage(level) : message}
      </p>
    </div>
  );
}
