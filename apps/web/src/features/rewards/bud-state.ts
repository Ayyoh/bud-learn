import { DAILY_GOAL_XP, type Rewards } from "@budlearn/contracts";
import type { Mood } from "@/features/look";

/** Bud nods off after this many days without studying, counting today. */
const SLEEPY_AFTER_DAYS = 3;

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
