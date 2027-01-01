import type { Achievement } from "@budlearn/contracts";
import { cn } from "@/lib/utils";
import { achievementIcons } from "./labels";

/** Those that aren't about studying itself. */
const colors: Partial<Record<Achievement["metric"], string>> = {
  streak: "bg-streak/12 text-streak",
  coins: "bg-coin/12 text-coin",
  items: "bg-coin/12 text-coin",
  outfits: "bg-coin/12 text-coin",
  borders: "bg-coin/12 text-coin",
  banners: "bg-coin/12 text-coin",
};

interface AchievementBadgeProps {
  metric: Achievement["metric"];
  unlocked: boolean;
  className?: string;
}

export function AchievementBadge({ metric, unlocked, className }: AchievementBadgeProps) {
  const Icon = achievementIcons[metric];
  return (
    <span
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-full",
        unlocked ? (colors[metric] ?? "bg-xp/12 text-xp") : "bg-muted text-muted-foreground",
        className,
      )}
    >
      <Icon aria-hidden className="size-5" />
    </span>
  );
}
