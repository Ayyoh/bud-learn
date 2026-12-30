import { levelOf } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Coins, Flame, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { rewardsQuery } from "./queries";

const item = "flex items-center gap-1.5";

/** Streak, level and coins in one line, for the sidebar. */
export function RewardSummary({ onNavigate }: { onNavigate?: () => void }) {
  const { data: rewards } = useQuery(rewardsQuery);
  if (!rewards) return null;
  const { level } = levelOf(rewards.xp);
  const { current } = rewards.streak;
  return (
    <Link
      to="/rewards"
      {...(onNavigate && { onClick: onNavigate })}
      aria-label={`Rewards: ${current}-day streak, level ${level}, ${rewards.coins} coins`}
      title="Rewards"
      className="mt-4 flex justify-between gap-2 rounded-lg border px-3 py-2 text-sm font-medium tabular-nums transition-colors outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
      activeProps={{ className: "bg-accent" }}
    >
      <span className={item}>
        <Flame aria-hidden className={cn("size-4", current > 0 ? "fill-current text-streak" : "text-muted-foreground")} />
        {current}
      </span>
      <span className={item}>
        <Star aria-hidden className="size-4 fill-current text-xp" />
        Lv {level}
      </span>
      <span className={item}>
        <Coins aria-hidden className="size-4 text-coin" />
        {rewards.coins.toLocaleString()}
      </span>
    </Link>
  );
}
