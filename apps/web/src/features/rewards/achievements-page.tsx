import { type AchievementKey, achievements, COINS } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { LoadError, Loading } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { AchievementList } from "./achievement-list";
import { PageBud } from "./page-bud";
import { rewardsQuery } from "./queries";

/** Every achievement there is. `share` gives a button to share one, from another feature. */
export function AchievementsPage({ share }: { share: (key: AchievementKey) => ReactNode }) {
  const { data: rewards, isError, refetch } = useQuery(rewardsQuery);
  return (
    <div data-wide>
      <Button asChild variant="ghost" size="sm" className="mb-4 -ml-3 text-muted-foreground">
        <Link to="/rewards">
          <ArrowLeft aria-hidden />
          Rewards
        </Link>
      </Button>
      <h1 className="text-2xl font-semibold tracking-tight">
        Achievements
        <PageBud holding="trophy" />
      </h1>
      <p className="mt-2 mb-8 text-muted-foreground">
        {rewards && `${rewards.achievements.filter(({ unlockedAt }) => unlockedAt).length} of ${achievements.length} unlocked. `}
        Each one brings {COINS.achievement} coins.
      </p>
      {rewards ? (
        <AchievementList states={rewards.achievements} share={share} className="xl:grid-cols-3 wide:grid-cols-4" />
      ) : isError ? (
        <LoadError message="Couldn't load your achievements." onRetry={() => void refetch()} />
      ) : (
        <Loading label="Loading achievements…" />
      )}
    </div>
  );
}
