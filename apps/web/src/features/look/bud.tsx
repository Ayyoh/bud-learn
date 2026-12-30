import type { OutfitKey } from "@budlearn/contracts";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Happy after studying, awake while there is something to do, sleepy after some days away, and cheering when something is earned. */
export type Mood = "happy" | "awake" | "sleepy" | "cheering";

const LEAF = "#4fa564";
const LEAF_LIGHT = "#7cc784";
const INK = "#1f3a2b";

/** What grows on Bud's head, from the level it starts at. Drawn upward from 0, 0. */
const growth: { from: number; name: string; drawing: ReactNode }[] = [
  {
    from: 1,
    name: "a small sprout",
    drawing: (
      <>
        <path d="M0 2V-9" stroke={LEAF} strokeWidth="3.5" strokeLinecap="round" />
        <path d="M0-8C2-18 12-20 17-17 15-9 8-5 0-8z" fill={LEAF_LIGHT} />
      </>
    ),
  },
  {
    from: 3,
    name: "two leaves",
    drawing: (
      <>
        <path d="M0 2V-11" stroke={LEAF} strokeWidth="3.5" strokeLinecap="round" />
        <path d="M0-10C3-21 15-24 21-20 18-10 9-6 0-10z" fill={LEAF_LIGHT} />
        <path d="M0-10C-3-21-15-24-21-20-18-10-9-6 0-10z" fill={LEAF} />
      </>
    ),
  },
  {
    from: 6,
    name: "a flower bud",
    drawing: (
      <>
        <path d="M0 2V-17" stroke={LEAF} strokeWidth="3.5" strokeLinecap="round" />
        <path d="M0-6C4-15 15-17 20-13 17-5 8-2 0-6z" fill={LEAF_LIGHT} />
        <path d="M0-6C-4-15-15-17-20-13-17-5-8-2 0-6z" fill={LEAF} />
        <path d="M0-15C-10-20-8-31 0-37 8-31 10-20 0-15z" fill="#f28ab2" />
        <path d="M0-15C-9-16-9-22-7-26-4-22 4-22 7-26 9-22 9-16 0-15z" fill={LEAF} />
      </>
    ),
  },
  {
    from: 10,
    name: "a flower in bloom",
    drawing: (
      <>
        <path d="M0 2V-18" stroke={LEAF} strokeWidth="3.5" strokeLinecap="round" />
        <path d="M0-5C4-14 15-16 20-12 17-4 8-1 0-5z" fill={LEAF_LIGHT} />
        <path d="M0-5C-4-14-15-16-20-12-17-4-8-1 0-5z" fill={LEAF} />
        {[0, 72, 144, 216, 288].map((angle) => (
          <ellipse key={angle} cy="-35" rx="6.5" ry="9" fill="#f28ab2" transform={`rotate(${angle} 0 -26)`} />
        ))}
        <circle cy="-26" r="6" fill="#ffd45c" />
      </>
    ),
  },
];

export const growthAt = (level: number) => growth.findLast(({ from }) => level >= from) ?? growth[0];
export const nextGrowth = (level: number) => growth.find(({ from }) => level < from);

/** Bud's head tops out at y = 70, its eyes are at 98 and its neck at 121. A hat lifts what grows on Bud's head to its top. */
const outfits: Record<OutfitKey, { lift?: number; drawing: ReactNode }> = {
  bow_tie: {
    drawing: (
      <>
        <path d="M60 124L43 115v18zM60 124l17-9v18z" fill="#e5484d" />
        <circle cx="60" cy="124" r="4.5" fill="#b62f35" />
      </>
    ),
  },
  glasses: {
    drawing: (
      <g fill="#ffffff" fillOpacity="0.35" stroke="#2b2b33" strokeWidth="3">
        <circle cx="46" cy="98" r="11" />
        <circle cx="74" cy="98" r="11" />
        <path d="M57 97q3-3 6 0M35 96l-9-3M85 96l9-3" fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  scarf: {
    drawing: (
      <>
        <path d="M25 116c18 12 52 12 70 0l2 10c-20 13-54 13-74 0z" fill="#e5484d" />
        <path d="M76 126l12-3 5 21-13 3z" fill="#c93a40" />
        <path d="M37 121l-1 10M52 125v10M68 125v10M83 121l1 9M79 139l13-3" stroke="#ffd9d9" strokeWidth="3" />
      </>
    ),
  },
  headphones: {
    drawing: (
      <>
        <path d="M22 98C20 50 100 50 98 98" fill="none" stroke="#33333d" strokeWidth="6" strokeLinecap="round" />
        <rect x="14" y="88" width="14" height="25" rx="7" fill="#7c5cf0" />
        <rect x="92" y="88" width="14" height="25" rx="7" fill="#7c5cf0" />
      </>
    ),
  },
  cap: {
    lift: 17,
    drawing: (
      <>
        <path d="M37 66h46v13c-14 7-32 7-46 0z" fill="#2b2b38" />
        <path d="M60 51l42 14-42 14-42-14z" fill="#3d3d4f" />
        <path d="M60 65l33 5v17" fill="none" stroke="#f5b83d" strokeWidth="2.5" />
        <path d="M90 86h6l2 10H88z" fill="#f5b83d" />
      </>
    ),
  },
  wizard_hat: {
    lift: 39,
    drawing: (
      <>
        <path d="M34 76C46 62 52 44 60 30c8 14 14 32 26 46z" fill="#4c3fb0" />
        <ellipse cx="60" cy="76" rx="40" ry="7.5" fill="#5d4fc9" />
        <path d="M37 72c14 5 32 5 46 0l-3-6c-12 4-28 4-40 0z" fill="#f5b83d" />
        <path d="M60 44l2 4 4 .6-3 3 .8 4.4-3.8-2-3.8 2 .8-4.4-3-3 4-.6z" fill="#ffe08a" />
      </>
    ),
  },
  crown: {
    lift: 11,
    drawing: (
      <>
        <path d="M36 77l-4-27 15 12 13-17 13 17 15-12-4 27c-15 5-33 5-48 0z" fill="#f7c33f" />
        <path d="M36 77c15 5 33 5 48 0l-1-6c-14 4-32 4-46 0z" fill="#d99a1c" />
        <circle cx="60" cy="66" r="3.5" fill="#e5484d" />
        <circle cx="45" cy="67" r="2.5" fill="#3f8ee0" />
        <circle cx="75" cy="67" r="2.5" fill="#3f8ee0" />
      </>
    ),
  },
};

function Face({ mood }: { mood: Mood }) {
  if (mood === "sleepy") {
    return (
      <g fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round">
        <path d="M40 98q6 5 12 0M68 98q6 5 12 0M56 111h8" />
      </g>
    );
  }
  if (mood === "cheering") {
    return (
      <>
        <path d="M40 100q6-9 12 0M68 100q6-9 12 0" fill="none" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
        <path d="M50 106h20c0 14-20 14-20 0z" fill={INK} />
        <path d="M55 114c3-3 7-3 10 0-3 3-7 3-10 0z" fill="#f28a8a" />
      </>
    );
  }
  return (
    <>
      <g className="origin-[60px_98px] motion-safe:animate-blink">
        {[46, 74].map((x) => (
          <g key={x}>
            <ellipse cx={x} cy="98" rx="4.5" ry="5.5" fill={INK} />
            <circle cx={x + 1.5} cy="96" r="1.7" fill="#ffffff" />
          </g>
        ))}
      </g>
      <path
        d={mood === "happy" ? "M50 107q10 10 20 0" : "M54 109q6 4 12 0"}
        fill="none"
        stroke={INK}
        strokeWidth="3"
        strokeLinecap="round"
      />
    </>
  );
}

interface BudProps {
  level: number;
  mood?: Mood;
  outfit?: OutfitKey | null;
  className?: string;
}

/** The student's companion. It grows with their level. */
export function Bud({ level, mood = "awake", outfit = null, className }: BudProps) {
  const worn = outfit && outfits[outfit];
  const cheering = mood === "cheering";
  return (
    <svg
      viewBox="0 0 120 152"
      aria-hidden
      data-mood={mood}
      data-outfit={outfit ?? "none"}
      className={cn("shrink-0 overflow-visible", className)}
    >
      <ellipse cx="60" cy="146" rx="31" ry="4" fill="currentColor" opacity="0.12" />
      <g className={cheering ? "motion-safe:animate-hop" : "origin-[60px_146px] motion-safe:animate-breathe"}>
        <g transform={`translate(60 ${72 - (worn?.lift ?? 0)})${outfit === "wizard_hat" ? " scale(0.7)" : ""}`}>
          <g transform={mood === "sleepy" ? "rotate(18)" : undefined}>{growthAt(level)?.drawing}</g>
        </g>
        <path d={cheering ? "M27 108C16 104 10 94 10 84c9 1 18 8 22 17z" : "M27 112c-9 3-15 11-15 20 9 1 17-4 21-12z"} fill={LEAF} />
        <path d={cheering ? "M93 108c11-4 17-14 17-24-9 1-18 8-22 17z" : "M93 112c9 3 15 11 15 20-9 1-17-4-21-12z"} fill={LEAF} />
        <ellipse cx="46" cy="143" rx="10" ry="5" fill={LEAF} />
        <ellipse cx="74" cy="143" rx="10" ry="5" fill={LEAF} />
        <path d="M60 70c25 0 38 18 38 40 0 20-14 34-38 34s-38-14-38-34c0-22 13-40 38-40z" fill="#a5dba4" />
        <path d="M60 144c-13 0-22-6-22-16s10-13 22-13 22 3 22 13-9 16-22 16z" fill="#cdeec6" />
        <circle cx="34" cy="108" r="5.5" fill="#f5a3a3" opacity="0.7" />
        <circle cx="86" cy="108" r="5.5" fill="#f5a3a3" opacity="0.7" />
        <Face mood={mood} />
        {worn?.drawing}
      </g>
      {mood === "sleepy" && (
        <g fill="currentColor" opacity="0.6" fontWeight="700" className="font-sans">
          <text x="94" y="72" fontSize="15">
            z
          </text>
          <text x="105" y="58" fontSize="11">
            z
          </text>
        </g>
      )}
    </svg>
  );
}
