import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { LevelCard } from "./level-card";
import { QuestList } from "./quest-list";
import { rewardsQuery } from "./queries";
import { StreakCard } from "./streak-card";

/** Streak, level and quests, for Home. */
export function TodayRewards() {
  const { data: rewards } = useQuery(rewardsQuery);
  if (!rewards) return null;
  return (
    <>
      <section aria-label="Streak and level" className="mt-8 grid gap-3 sm:grid-cols-2">
        <StreakCard rewards={rewards} />
        <LevelCard rewards={rewards} />
      </section>
      <section className="mt-10">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="font-medium">Today's quests</h2>
          <Link to="/rewards" className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
            See your rewards
          </Link>
        </div>
        <QuestList quests={rewards.quests} boosted={rewards.boosts.quests} />
      </section>
    </>
  );
}
