import { BOOST, COINS, type Quest } from "@budlearn/contracts";
import { Link } from "@tanstack/react-router";
import { CircleCheck, Coins } from "lucide-react";
import { cn } from "@/lib/utils";
import { questLabel, questPages } from "./labels";
import { Meter } from "./meter";

export function QuestList({ quests, boosted }: { quests: Quest[]; boosted: boolean }) {
  return (
    <ul className="divide-y overflow-hidden rounded-xl border bg-card">
      {quests.map(({ metric, target, progress }) => {
        const done = progress >= target;
        return (
          <li key={metric}>
            <Link
              to={questPages[metric]}
              className="block px-4 py-3 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
            >
              <span className="flex items-center gap-3 text-sm">
                <span className={cn("mr-auto", done && "text-muted-foreground")}>{questLabel({ metric, target })}</span>
                {done ? (
                  <span className="flex shrink-0 items-center gap-1.5 font-medium">
                    <CircleCheck aria-hidden className="size-4 text-xp" />
                    Done
                  </span>
                ) : (
                  <span className="flex shrink-0 items-center gap-1 text-muted-foreground tabular-nums">
                    <Coins aria-hidden className="size-4 text-coin" />+{COINS.quest * (boosted ? BOOST : 1)}
                    <span className="sr-only">coins</span>
                  </span>
                )}
              </span>
              {!done && (
                <span className="mt-2 grid grid-cols-[1fr_auto] items-center gap-3">
                  <Meter value={progress} max={target} />
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {progress} of {target}
                  </span>
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
