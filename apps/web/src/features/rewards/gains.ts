import { achievements, levelOf, type Rewards } from "@budlearn/contracts";
import { questLabel } from "./labels";

export interface Highlight {
  kind: "level" | "streak" | "achievement" | "quest";
  text: string;
}
export interface Gains {
  xp: number;
  coins: number;
  /** Most exciting first. */
  highlights: Highlight[];
}

/** What is new since the last look. */
export function gainsBetween(before: Rewards, after: Rewards): Gains {
  const [lastDay, today] = [before.streak.week.at(-1), after.streak.week.at(-1)];
  const sameDay = lastDay?.date === today?.date;
  const highlights: Highlight[] = [];

  const { level } = levelOf(after.xp);
  if (level > levelOf(before.xp).level) highlights.push({ kind: "level", text: `You reached level ${level}!` });
  if (today?.done && !(sameDay && lastDay?.done)) {
    const { current } = after.streak;
    highlights.push({ kind: "streak", text: current > 1 ? `${current}-day streak!` : "You started a streak!" });
  }
  for (const { key, title } of achievements) {
    const unlocked = ({ achievements }: Rewards) => achievements.some((row) => row.key === key && row.unlockedAt);
    if (unlocked(after) && !unlocked(before)) highlights.push({ kind: "achievement", text: `Achievement: ${title}` });
  }
  for (const quest of after.quests) {
    const earlier = sameDay ? before.quests.find(({ metric }) => metric === quest.metric) : undefined;
    if (quest.progress >= quest.target && (earlier?.progress ?? 0) < quest.target) {
      highlights.push({ kind: "quest", text: `Quest done: ${questLabel(quest)}` });
    }
  }
  return { xp: after.xp - before.xp, coins: Math.max(0, after.coins - before.coins), highlights };
}
