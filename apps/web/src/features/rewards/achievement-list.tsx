import { type Achievement, type AchievementKey, achievements, type Rewards } from "@budlearn/contracts";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { AchievementBadge } from "./achievement-badge";
import { Meter } from "./meter";

interface AchievementListProps {
  states: Rewards["achievements"];
  limit?: number;
  /** A button to share an unlocked one, from another feature. */
  share?: (key: AchievementKey) => ReactNode;
  className?: string;
}

/** Achievements with how far the student is: all of them, or the first few. */
export function AchievementList({ states, limit, share, className }: AchievementListProps) {
  const stateOf = new Map(states.map((state) => [state.key, state]));
  return (
    <ul aria-label="Achievements" className={cn("grid gap-3 sm:grid-cols-2", className)}>
      {achievements.slice(0, limit).map((achievement) => {
        const { progress = 0, unlockedAt = null } = stateOf.get(achievement.key) ?? {};
        return <AchievementTile key={achievement.key} achievement={achievement} progress={progress} unlockedAt={unlockedAt} share={unlockedAt && share?.(achievement.key)} />;
      })}
    </ul>
  );
}

interface AchievementTileProps {
  achievement: Achievement;
  progress: number;
  unlockedAt: string | null;
  share: ReactNode;
}

function AchievementTile({ achievement: { title, description, metric, target }, progress, unlockedAt, share }: AchievementTileProps) {
  return (
    <li className="flex gap-3 rounded-xl border bg-card p-4">
      <AchievementBadge metric={metric} unlocked={unlockedAt !== null} />
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-medium">{title}</h3>
        <p className="text-xs text-muted-foreground">{description}</p>
        {unlockedAt ? (
          <p className="mt-2 text-xs font-medium">
            Unlocked {new Date(unlockedAt).toLocaleDateString(undefined, { dateStyle: "medium" })}
          </p>
        ) : (
          <div className="mt-2.5 grid grid-cols-[1fr_auto] items-center gap-3">
            <Meter value={progress} max={target} />
            <span className="text-xs text-muted-foreground tabular-nums">
              {progress.toLocaleString()} of {target.toLocaleString()}
            </span>
          </div>
        )}
      </div>
      {share && <div className="-mt-2 -mr-2">{share}</div>}
    </li>
  );
}
