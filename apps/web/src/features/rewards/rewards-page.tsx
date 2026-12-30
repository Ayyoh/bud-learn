import {
  type Achievement,
  achievements,
  COINS,
  DAILY_XP_LIMIT,
  REWARDED_TASKS_A_DAY,
  type Rewards,
  XP,
} from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ShoppingBag } from "lucide-react";
import { PageBud } from "./page-bud";
import { LoadError, Loading } from "@/components/query-state";
import { StatTiles } from "@/components/stat-tiles";
import { Button } from "@/components/ui/button";
import { plural } from "@/lib/text";
import { AchievementBadge } from "./achievement-badge";
import { LevelCard } from "./level-card";
import { Meter } from "./meter";
import { QuestList } from "./quest-list";
import { rewardsQuery } from "./queries";
import { StreakCard } from "./streak-card";

export function RewardsPage() {
  const { data: rewards, isError, refetch } = useQuery(rewardsQuery);
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">
          Rewards
          <PageBud holding="trophy" />
        </h1>
        <Button asChild variant="outline">
          <Link to="/shop">
            <ShoppingBag aria-hidden />
            Shop
          </Link>
        </Button>
      </div>
      <p className="mt-2 text-muted-foreground">Everything here is earned by studying.</p>
      {rewards ? (
        <Overview rewards={rewards} />
      ) : isError ? (
        <LoadError message="Couldn't load your rewards." onRetry={() => void refetch()} />
      ) : (
        <Loading label="Loading rewards…" />
      )}
    </>
  );
}

function Overview({ rewards }: { rewards: Rewards }) {
  const stateOf = new Map(rewards.achievements.map((row) => [row.key, row]));
  const unlocked = rewards.achievements.filter(({ unlockedAt }) => unlockedAt).length;
  return (
    <>
      <section aria-label="Streak and level" className="mt-8 grid gap-3 sm:grid-cols-2">
        <StreakCard rewards={rewards} />
        <LevelCard rewards={rewards} />
      </section>
      <div className="mt-3">
        <StatTiles
          label="Totals"
          tiles={[
            ["XP today", rewards.todayXp],
            ["XP in all", rewards.xp.toLocaleString()],
            ["Longest streak", plural(rewards.streak.best, "day")],
            ["Achievements", `${unlocked} of ${achievements.length}`],
          ]}
        />
      </div>

      <section className="mt-12">
        <h2 className="font-medium">Today's quests</h2>
        <p className="mt-1 mb-3 text-sm text-muted-foreground">
          New ones every day. Finish all three for {COINS.allQuests} extra coins.
        </p>
        <QuestList quests={rewards.quests} />
      </section>

      <section className="mt-12">
        <h2 className="font-medium">Achievements</h2>
        <p className="mt-1 mb-3 text-sm text-muted-foreground">Each one brings {COINS.achievement} coins.</p>
        <ul className="grid gap-3 sm:grid-cols-2">
          {achievements.map((achievement) => {
            const { progress = 0, unlockedAt = null } = stateOf.get(achievement.key) ?? {};
            return <AchievementTile key={achievement.key} achievement={achievement} progress={progress} unlockedAt={unlockedAt} />;
          })}
        </ul>
      </section>

      <section className="mt-12">
        <h2 className="mb-3 font-medium">How to earn</h2>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground marker:text-foreground">
          <li>
            {XP.rightAnswer} XP for a right quiz answer, or {XP.partialAnswer} if it's partly right
          </li>
          <li>{XP.card} XP for a flashcard you review, however well you knew it</li>
          <li>
            {XP.task} XP for a planner step you finish, up to {REWARDED_TASKS_A_DAY} a day
          </li>
          <li>{COINS.levelUp} coins for every new level</li>
          <li>Each question and card counts once a day, and a day can bring up to {DAILY_XP_LIMIT} XP</li>
        </ul>
      </section>
    </>
  );
}

interface AchievementTileProps {
  achievement: Achievement;
  progress: number;
  unlockedAt: string | null;
}

function AchievementTile({ achievement: { title, description, metric, target }, progress, unlockedAt }: AchievementTileProps) {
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
    </li>
  );
}
