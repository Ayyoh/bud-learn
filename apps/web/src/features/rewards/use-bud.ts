import { levelOf } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useLook } from "@/features/look";
import { budState } from "./bud-state";
import { onCelebrate } from "./celebrate";
import { rewardsQuery } from "./queries";

const CHEER_MS = 2500;

/** The student's own Bud, or null until it has loaded. Cheers when something is earned, or when asked to. */
export function useBud() {
  const { data: rewards } = useQuery(rewardsQuery);
  const { outfits } = useLook();
  const [cheer, setCheer] = useState<{ touched: boolean } | null>(null);
  useEffect(() => onCelebrate(() => setCheer({ touched: false })), []);
  useEffect(() => {
    if (!cheer) return;
    const timer = setTimeout(() => setCheer(null), CHEER_MS);
    return () => clearTimeout(timer);
  }, [cheer]);
  if (!rewards) return null;
  const { mood, message } = budState(rewards);
  return {
    level: levelOf(rewards.xp).level,
    mood: cheer ? ("cheering" as const) : mood,
    outfits,
    message,
    touched: cheer?.touched ?? false,
    touch: () => setCheer({ touched: true }),
  };
}
