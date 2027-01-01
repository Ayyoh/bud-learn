import {
  BOOST,
  COINS,
  DAILY_XP_LIMIT,
  MAX_FREEZES,
  MAX_REPAIR_DAYS,
  POWER_UP_PRICES,
  type PowerUp,
  powerUps,
  type Rewards,
  XP_BOOST_MINUTES,
} from "@budlearn/contracts";
import { Coins, HeartPulse, type LucideIcon, Snowflake, Zap } from "lucide-react";
import { useXpBoost } from "@/features/rewards";
import { api } from "@/lib/api";
import { formatTime, timeZone } from "@/lib/days";
import { cn } from "@/lib/utils";
import { PurchaseDialog } from "./purchase-dialog";

const looks: Record<PowerUp, { name: string; icon: LucideIcon; className: string }> = {
  freeze: { name: "Streak freeze", icon: Snowflake, className: "bg-freeze/12 text-freeze" },
  repair: { name: "Streak repair", icon: HeartPulse, className: "bg-streak/12 text-streak" },
  xp_boost: { name: "Double XP", icon: Zap, className: "bg-xp/12 text-xp" },
  quest_boost: { name: "Double quest coins", icon: Coins, className: "bg-coin/12 text-coin" },
};

interface Offer {
  description: string;
  /** Said before buying. */
  details: string;
  /** How many there are, or why it can't be bought now. */
  state?: string;
  available: boolean;
}

function offersFor({ todayXp, streak: { freezes, lost }, quests, boosts }: Rewards, xpUntil: string | null): Record<PowerUp, Offer> {
  const questsLeft = quests.filter(({ progress, target }) => progress < target).length;
  const xpFull = todayXp >= DAILY_XP_LIMIT;
  const questCoins = (questsLeft * COINS.quest + COINS.allQuests) * BOOST;
  return {
    freeze: {
      description: "Covers a day you miss, so your streak goes on. It's used automatically.",
      details: "Covers the next day you miss. It can't bring back a streak you already lost.",
      state: `You have ${freezes} of ${MAX_FREEZES}`,
      available: freezes < MAX_FREEZES,
    },
    repair: {
      description: lost > 0 ? `Brings back your ${lost}-day streak.` : `Brings back a streak within ${MAX_REPAIR_DAYS} days of losing it.`,
      details: `Brings back your ${lost}-day streak. Study today to keep it going.`,
      ...(lost === 0 && { state: "Nothing to repair" }),
      available: lost > 0,
    },
    xp_boost: {
      description: `Everything you study brings ${BOOST}× XP for ${XP_BOOST_MINUTES} minutes.`,
      details: `It starts right away and lasts ${XP_BOOST_MINUTES} minutes. A day still brings up to ${DAILY_XP_LIMIT} XP, and you have ${todayXp}.`,
      ...(xpUntil ? { state: `On until ${formatTime(xpUntil)}` } : xpFull && { state: "You have all of today's XP" }),
      available: !xpUntil && !xpFull,
    },
    quest_boost: {
      description: `Quests you finish today bring ${BOOST}× coins${questsLeft > 0 ? `, up to ${questCoins}` : ""}.`,
      details: "It lasts until midnight, and counts for quests you haven't finished yet.",
      ...(boosts.quests ? { state: "On for today" } : questsLeft === 0 && { state: "Today's quests are done" }),
      available: !boosts.quests && questsLeft > 0,
    },
  };
}

/** What is used up rather than kept. */
export function PowerUps({ rewards }: { rewards: Rewards }) {
  const offers = offersFor(rewards, useXpBoost(rewards));
  return (
    <ul aria-label="Power-ups" className="grid gap-3 lg:grid-cols-2 wide:grid-cols-1">
      {powerUps.map((powerUp) => {
        const { name, icon: Icon, className } = looks[powerUp];
        const { description, details, state, available } = offers[powerUp];
        return (
          <li key={powerUp} className="flex items-center gap-3 rounded-xl border bg-card p-3.5">
            <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-full", className)}>
              <Icon aria-hidden className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-medium">{name}</h3>
              <p className="text-xs text-muted-foreground">{description}</p>
              {state && <p className="mt-1 text-xs font-medium">{state}</p>}
            </div>
            {available && (
              <PurchaseDialog
                name={name}
                description={details}
                price={POWER_UP_PRICES[powerUp]}
                coins={rewards.coins}
                buy={(id) => api.buyPowerUp({ id, powerUp, timeZone: timeZone() })}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}
