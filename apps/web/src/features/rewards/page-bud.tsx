import { Bud, type Holding } from "@/features/look";
import { cn } from "@/lib/utils";
import { useBud } from "./use-bud";

interface PageBudProps {
  /** Something that suits the page. */
  holding?: Holding;
  /** For titles right below something else. */
  small?: boolean;
}

/** Bud standing at the end of a page's title. Goes inside the heading, after its text, and takes no extra height. */
export function PageBud({ holding, small = false }: PageBudProps) {
  const bud = useBud();
  if (!bud) return null;
  const { level, mood, outfits, touch } = bud;
  return (
    <span
      aria-hidden
      onPointerEnter={touch}
      className={cn(
        "ml-3 inline-block animate-in align-bottom text-foreground duration-300 fade-in zoom-in-50",
        small ? "-mt-4 mr-2 h-11" : "-mt-8 mr-3 h-16",
      )}
    >
      <Bud level={level} mood={mood} outfits={outfits} holding={holding ?? null} className="h-full" />
    </span>
  );
}

/** Text with Bud holding on to its first word, one arm behind it and one in front. */
export function BudHug({ children: text }: { children: string }) {
  const bud = useBud();
  const [first = "", ...rest] = text.split(" ");
  const place = "absolute right-full bottom-[0.08em] -mr-[0.32em] h-[3.1em]";
  return (
    <>
      <span onPointerEnter={bud?.touch} className="relative isolate inline-block">
        {bud && <Bud level={bud.level} mood={bud.mood} outfits={bud.outfits} hug="behind" className={cn(place, "-z-10")} />}
        {first}
        {bud && <Bud level={bud.level} mood={bud.mood} hug="front" className={cn(place, "pointer-events-none")} />}
      </span>
      {rest.length > 0 && ` ${rest.join(" ")}`}
    </>
  );
}
