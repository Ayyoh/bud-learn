import type { Rewards } from "@budlearn/contracts";
import { useEffect, useState } from "react";

/** When double XP ends, or null once it has, without having to load the rewards again. */
export function useXpBoost({ boosts: { xpUntil } }: Pick<Rewards, "boosts">): string | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!xpUntil) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, Date.parse(xpUntil) - Date.now()));
    return () => clearTimeout(timer);
  }, [xpUntil]);
  return xpUntil && Date.parse(xpUntil) > now ? xpUntil : null;
}
