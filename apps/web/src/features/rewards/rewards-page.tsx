import {
  achievements,
  BOOST,
  COINS,
  DAILY_XP_LIMIT,
  REWARDED_TASKS_A_DAY,
  type Rewards,
  XP,
} from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight, ShoppingBag } from "lucide-react";
import { PageBud } from "./page-bud";
import { LoadError, Loading } from "@/components/query-state";
import { StatTiles } from "@/components/stat-tiles";
import { Button } from "@/components/ui/button";
import { plural } from "@/lib/text";
import { AchievementList } from "./achievement-list";
import { LevelCard } from "./level-card";
import { QuestList } from "./quest-list";
import { rewardsQuery } from "./queries";
import { StreakCard } from "./streak-card";

/** The rest are on their own page. */
const ACHIEVEMENTS_SHOWN = 10;

export function RewardsPage() {
  const { data: rewards, isError, refetch } = useQuery(rewardsQuery);
  return (
    <div data-wide>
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
    </div>
  );
}

function Overview({ rewards }: { rewards: Rewards }) {
  const unlocked = rewards.achievements.filter(({ unlockedAt }) => unlockedAt).length;
  return (
    // The achievements stand beside everything else. The last row takes up what they leave over.
    <div className="gap-x-8 wide:grid wide:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] wide:grid-rows-[auto_auto_1fr]">
      <div>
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
      </div>

      <section className="mt-12 wide:col-start-1 wide:mt-10">
        <h2 className="font-medium">Today's quests</h2>
        <p className="mt-1 mb-3 text-sm text-muted-foreground">
          New ones every day. Finish all three for {COINS.allQuests * (rewards.boosts.quests ? BOOST : 1)} extra coins.
        </p>
        <QuestList quests={rewards.quests} boosted={rewards.boosts.quests} />
      </section>

      <section className="mt-12 wide:col-start-2 wide:row-span-3 wide:row-start-1 wide:mt-8">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-medium">Achievements</h2>
          <Button asChild variant="ghost" size="sm" className="text-muted-foreground">
            <Link to="/achievements">
              See all {achievements.length}
              <ArrowRight aria-hidden />
            </Link>
          </Button>
        </div>
        <p className="mt-1 mb-3 text-sm text-muted-foreground">Each one brings {COINS.achievement} coins.</p>
        <AchievementList states={rewards.achievements} limit={ACHIEVEMENTS_SHOWN} />
      </section>

      <section className="mt-12 wide:col-start-1 wide:mt-10">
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
    </div>
  );
}
