import { DAILY_GOAL_XP, levelOf, type Rewards } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Bud, type Mood, nextGrowth, useLook } from "@/features/look";
import { onCelebrate } from "./celebrate";
import { rewardsQuery } from "./queries";

/** Bud nods off after this many days without studying, counting today. */
const SLEEPY_AFTER_DAYS = 3;
const CHEER_MS = 2500;

export function budState({ xp, todayXp, streak: { current, week } }: Rewards): { mood: Mood; message: string } {
  if (xp === 0) return { mood: "awake", message: "Hi, I'm Bud! Take a quiz or review some cards, and I'll grow with you." };
  if (todayXp >= DAILY_GOAL_XP) return { mood: "happy", message: "You did it! Today is done, and anything more is a bonus." };
  if (todayXp === 0 && week.slice(-SLEEPY_AFTER_DAYS).every(({ done, frozen }) => !done && !frozen)) {
    return { mood: "sleepy", message: "Zzz… One quick quiz would wake me right up." };
  }
  const missing = DAILY_GOAL_XP - todayXp;
  if (current === 0) return { mood: "awake", message: `Ready when you are! ${missing} XP starts a new streak.` };
  const saved = week.at(-2)?.frozen ? "A freeze saved your streak yesterday. " : "";
  return { mood: "awake", message: `${saved}${missing} XP today keeps your ${current}-day streak going.` };
}

function growthMessage(level: number): string {
  const next = nextGrowth(level);
  return next ? `Hee hee! I'll grow ${next.name} at level ${next.from}.` : "Hee hee! Look how much we've grown together.";
}

/** Bud, saying how today is going. Cheers when something is earned, or when touched. */
export function BudGreeting() {
  const { data: rewards } = useQuery(rewardsQuery);
  const { outfit } = useLook();
  const [cheer, setCheer] = useState<{ touched: boolean } | null>(null);
  useEffect(() => onCelebrate(() => setCheer({ touched: false })), []);
  useEffect(() => {
    if (!cheer) return;
    const timer = setTimeout(() => setCheer(null), CHEER_MS);
    return () => clearTimeout(timer);
  }, [cheer]);
  if (!rewards) return null;
  const { level } = levelOf(rewards.xp);
  const { mood, message } = budState(rewards);
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        aria-label="Say hi to Bud"
        onClick={() => setCheer({ touched: true })}
        className="shrink-0 cursor-pointer rounded-xl pt-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Bud level={level} mood={cheer ? "cheering" : mood} outfit={outfit} className="h-28" />
      </button>
      <p
        role="status"
        className="relative max-w-60 rounded-xl border bg-card px-3.5 py-2.5 text-sm before:absolute before:top-1/2 before:-left-[5px] before:size-2 before:-translate-y-1/2 before:rotate-45 before:border-b before:border-l before:bg-card"
      >
        {cheer?.touched ? growthMessage(level) : message}
      </p>
    </div>
  );
}
