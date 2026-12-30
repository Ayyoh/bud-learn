import { levelOf } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { CircleCheck, Coins, Flame, type LucideIcon, Sparkles, Star, Trophy, X } from "lucide-react";
import { type CSSProperties, useEffect, useEffectEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Bud, useLook } from "@/features/look";
import { cn } from "@/lib/utils";
import { onCelebrate } from "./celebrate";
import type { Gains, Highlight } from "./gains";
import { rewardsQuery } from "./queries";

const SHOWN_MS = 7000;
const MAX_SHOWN = 3;

const looks: Record<Highlight["kind"], { icon: LucideIcon; className: string }> = {
  level: { icon: Star, className: "text-xp" },
  streak: { icon: Flame, className: "text-streak" },
  achievement: { icon: Trophy, className: "text-coin" },
  quest: { icon: CircleCheck, className: "text-xp" },
};

/** Shows what the student just earned, over any page. */
export function Celebrations() {
  const [shown, setShown] = useState<(Gains & { id: number })[]>([]);
  useEffect(() => {
    let next = 0;
    return onCelebrate((gains) => {
      next += 1;
      const id = next;
      setShown((current) => [...current, { ...gains, id }].slice(-MAX_SHOWN));
    });
  }, []);
  const remove = (id: number) => setShown((current) => current.filter((gains) => gains.id !== id));
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 top-16 z-45 flex flex-col items-center gap-3 px-4 md:top-6 md:items-end md:px-6"
    >
      {shown.map(({ id, ...gains }) => (
        <Celebration key={id} gains={gains} onClose={() => remove(id)} />
      ))}
    </div>
  );
}

function Celebration({ gains: { xp, coins, highlights }, onClose }: { gains: Gains; onClose: () => void }) {
  const [paused, setPaused] = useState(false);
  const { data: rewards } = useQuery({ ...rewardsQuery, enabled: false });
  const { outfits } = useLook();
  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => close(), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [paused]);
  return (
    <div
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      className="pointer-events-auto relative isolate w-80 max-w-full animate-in duration-300 fade-in slide-in-from-top-4 zoom-in-95"
    >
      {highlights.some(({ kind }) => kind !== "quest") && <Confetti />}
      <div className="flex items-center gap-3 rounded-xl border bg-popover p-4 pr-11 text-popover-foreground shadow-xl">
        <Bud level={levelOf(rewards?.xp ?? 0).level} mood="cheering" outfits={outfits} className="h-18" />
        <div className="min-w-0">
          {highlights.length > 0 && (
            <ul className="mb-2 space-y-1.5">
              {highlights.map(({ kind, text }, index) => {
                const { icon: Icon, className } = looks[kind];
                return (
                  <li key={text} className={cn("flex items-start gap-2 text-sm", index === 0 && "font-semibold")}>
                    <Icon aria-hidden className={cn("mt-0.5 size-4 shrink-0", className)} />
                    {text}
                  </li>
                );
              })}
            </ul>
          )}
          <p className="flex items-center gap-4 text-sm font-medium tabular-nums">
            {xp > 0 && (
              <span className="flex items-center gap-1.5">
                <Sparkles aria-hidden className="size-4 text-xp" />+{xp} XP
              </span>
            )}
            {coins > 0 && (
              <span className="flex items-center gap-1.5">
                <Coins aria-hidden className="size-4 text-coin" />+{coins} coins
              </span>
            )}
          </p>
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="Close" className="absolute top-2 right-2" onClick={onClose}>
          <X aria-hidden />
        </Button>
      </div>
    </div>
  );
}

const colors = ["bg-xp", "bg-streak", "bg-coin", "bg-foreground"];
const pieces = Array.from({ length: 28 }, (_, index) => {
  // Evenly around a circle, at mixed distances.
  const angle = (index / 28) * 2 * Math.PI;
  const distance = 90 + ((index * 47) % 90);
  return {
    color: colors[index % colors.length],
    style: {
      "--fly-x": `${Math.round(Math.cos(angle) * distance * 1.5)}px`,
      "--fly-y": `${Math.round(Math.sin(angle) * distance)}px`,
      animationDelay: `${(index % 5) * 30}ms`,
    } as CSSProperties,
  };
});

function Confetti() {
  return (
    <span aria-hidden className="absolute top-1/2 left-1/2 -z-10 motion-reduce:hidden">
      {pieces.map(({ color, style }, index) => (
        <span key={index} className={cn("absolute h-2.5 w-1.5 animate-confetti rounded-xs", color)} style={style} />
      ))}
    </span>
  );
}
