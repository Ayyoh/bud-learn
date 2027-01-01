import { BOOST, levelOf, type Rewards } from "@budlearn/contracts";
import { Coins, Star, Zap } from "lucide-react";
import { formatTime } from "@/lib/days";
import { Meter } from "./meter";
import { useXpBoost } from "./use-xp-boost";

export function LevelCard({ rewards }: { rewards: Rewards }) {
  const { xp, coins } = rewards;
  const boostedUntil = useXpBoost(rewards);
  const { level, earned, needed } = levelOf(xp);
  return (
    <div className="flex flex-col rounded-xl border bg-card p-4">
      <div className="flex items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-xp/12 text-xp">
          <Star aria-hidden className="size-6 fill-current" />
        </span>
        <div className="mr-auto">
          <p className="text-xl font-semibold">Level {level}</p>
          {boostedUntil && (
            <p className="flex items-center gap-1 text-xs font-medium text-xp">
              <Zap aria-hidden className="size-3.5 fill-current" />
              {BOOST}× XP until {formatTime(boostedUntil)}
            </p>
          )}
        </div>
        <p className="flex items-center gap-1.5 text-sm font-medium tabular-nums">
          <Coins aria-hidden className="size-4 text-coin" />
          {coins.toLocaleString()} <span className="sr-only">coins</span>
        </p>
      </div>
      <div className="mt-auto pt-4">
        <Meter value={earned} max={needed} />
        <p className="mt-2 text-xs text-muted-foreground tabular-nums">
          {(needed - earned).toLocaleString()} XP to level {level + 1}
        </p>
      </div>
    </div>
  );
}
