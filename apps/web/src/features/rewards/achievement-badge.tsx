import type { Achievement } from "@budlearn/contracts";
import { cn } from "@/lib/utils";
import { achievementIcons } from "./labels";

export function AchievementBadge({ metric, unlocked }: { metric: Achievement["metric"]; unlocked: boolean }) {
  const Icon = achievementIcons[metric];
  return (
    <span
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-full",
        unlocked ? (metric === "streak" ? "bg-streak/12 text-streak" : "bg-xp/12 text-xp") : "bg-muted text-muted-foreground",
      )}
    >
      <Icon aria-hidden className="size-5" />
    </span>
  );
}
