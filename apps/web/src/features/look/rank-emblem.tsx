import { type RankKey, rankOf } from "@budlearn/contracts";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Point = [x: number, y: number];
const CENTER = 32;

/** Corners at even steps around the center, going out and in when there are two radii. Starts at the top. */
const around = (corners: number, ...radii: number[]): Point[] =>
  Array.from({ length: corners * radii.length }, (_, index) => {
    const angle = (index / (corners * radii.length)) * 2 * Math.PI;
    const radius = radii[index % radii.length] ?? 0;
    return [CENTER + Math.sin(angle) * radius, CENTER - Math.cos(angle) * radius];
  });
const shield: Point[] = [[32, 9], [53, 16], [51, 36], [32, 55], [13, 36], [11, 16]];
const pathOf = (points: Point[]) => `M${points.map((point) => point.map((value) => value.toFixed(1)).join(" ")).join("L")}z`;

const WING = "M46 27L61 18 58 28 62 29 55 38 57 40 47 45z";
const GREAT_WING = "M44 24L63 9 60 21 64 22 58 32 61 34 53 42 55 45 44 50z";
const CROWN = "M24 13L21 2l6.500 5L32 0l4.500 7L43 2l-3 11z";

interface Emblem {
  /** Light side, dark side. */
  colors: [string, string];
  frame: Point[];
  wing?: string;
  crown?: boolean;
  /** White, about 22 wide around 32, 32. */
  sign: ReactNode;
}

/** Each rank adds something to the one before, so a higher one looks grander even without knowing the names. */
const emblems: Record<RankKey, Emblem> = {
  novice: {
    colors: ["#a3acb6", "#7a8591"],
    frame: around(36, 21),
    sign: (
      <>
        <path d="M32 43V31" fill="none" stroke="#fff" strokeWidth="2.500" strokeLinecap="round" />
        <path d="M32 33c0-7 5-10 11-10 0 7-5 10-11 10zM32 37c0-6-4-8-10-8 0 6 4 8 10 8z" />
      </>
    ),
  },
  apprentice: {
    colors: ["#cf8d56", "#a4642f"],
    frame: around(4, 26),
    sign: <path d="M29 20h6v3h-6zM29 24.500h6V38l-3 6-3-6z" transform="rotate(40 32 32)" />,
  },
  explorer: {
    colors: ["#4fb477", "#2f8a54"],
    frame: around(6, 24),
    sign: (
      <>
        <circle cx="32" cy="32" r="10.500" fill="none" stroke="#fff" strokeWidth="2.500" />
        <path d="M37.500 26.500L34 34l-7.500 3.500L30 30z" />
      </>
    ),
  },
  thinker: {
    colors: ["#2fb5b3", "#17807e"],
    frame: shield,
    sign: <path d="M32 19a9 9 0 0 0-5.500 16.100V38h11v-2.900A9 9 0 0 0 32 19zM27.500 40h9v2.200h-9zM29.500 43.800h5V46h-5z" />,
  },
  adept: {
    colors: ["#4b93ea", "#2a68ba"],
    frame: shield,
    wing: WING,
    sign: <path d="M31 25.500c-2.800-2-6.500-2.500-10.500-2.500v15c4 0 7.700.5 10.500 2.500zM33 25.500c2.800-2 6.500-2.500 10.500-2.500v15c-4 0-7.700.5-10.500 2.500z" />,
  },
  expert: {
    colors: ["#7376f2", "#474abf"],
    frame: around(6, 23),
    wing: WING,
    sign: <path d="M32 22l14 6-14 6-14-6zM24 32.500v6c4 3.500 12 3.500 16 0v-6l-8 3.500zM43.500 30.500h2V39h-2z" />,
  },
  master: {
    colors: ["#a566f2", "#7432be"],
    frame: around(8, 23),
    wing: GREAT_WING,
    sign: <path d={pathOf(around(5, 12.500, 5.500))} />,
  },
  virtuoso: {
    colors: ["#ee62ae", "#b92f7d"],
    frame: around(8, 25, 20),
    wing: GREAT_WING,
    sign: <path d="M35 18L22 34h8l-3 12 14-16h-8.500z" />,
  },
  sage: {
    colors: ["#f2604f", "#b93325"],
    frame: shield,
    wing: GREAT_WING,
    crown: true,
    sign: (
      <>
        <path d="M22 21l6 4h8l6-4v13.500a10 10 0 0 1-20 0z" />
        <g fill="#b93325">
          <circle cx="27.800" cy="31" r="2.600" />
          <circle cx="36.200" cy="31" r="2.600" />
          <path d="M30.300 34.500h3.400L32 38z" />
        </g>
      </>
    ),
  },
  luminary: {
    colors: ["#fcc534", "#d9860f"],
    frame: around(12, 26, 20.500),
    wing: GREAT_WING,
    crown: true,
    sign: (
      <>
        <circle cx="32" cy="32" r="6" />
        {Array.from({ length: 8 }, (_, index) => (
          <path key={index} d="M30.700 22.800L32 18.500l1.300 4.300z" transform={`rotate(${index * 45} 32 32)`} />
        ))}
      </>
    ),
  },
};

interface RankEmblemProps {
  mmr: number;
  /** Leaves out the division, to show the rank as a whole. */
  whole?: boolean;
  className?: string;
}

/** The sign of a battle rank, with a gem for each division reached in it. Its name is always written near it. */
export function RankEmblem({ mmr, whole = false, className }: RankEmblemProps) {
  const { rank, division } = rankOf(mmr);
  const { key } = rank;
  const gems = whole ? 0 : (division ?? 0);
  const { colors, frame, wing, crown, sign } = emblems[key];
  const [light, dark] = colors;
  // Every frame is the same on both sides, so one half can be drawn in the darker color.
  const half = frame.filter(([x]) => x >= CENTER - 0.01);
  return (
    <svg viewBox="0 0 64 64" aria-hidden data-rank={key} className={cn("shrink-0", className)}>
      {wing && (
        <>
          <path d={wing} fill={dark} />
          <path d={wing} fill={light} transform="matrix(-1 0 0 1 64 0)" />
        </>
      )}
      <path d={pathOf(frame)} fill={light} />
      <path d={pathOf(half)} fill={dark} />
      <path d={pathOf(frame)} fill="none" stroke="#fff" strokeOpacity="0.45" strokeWidth="1.500" transform="translate(32 32) scale(0.86) translate(-32 -32)" />
      {crown && <path d={CROWN} fill="#ffd95e" stroke={dark} strokeWidth="1.500" strokeLinejoin="round" />}
      <g fill="#fff">{sign}</g>
      {Array.from({ length: gems }, (_, index) => (
        <path
          key={index}
          data-gem
          d="M0-5L4.500 0 0 5-4.500 0z"
          fill="#fff"
          stroke={dark}
          strokeWidth="2"
          strokeLinejoin="round"
          transform={`translate(${CENTER + (index - (gems - 1) / 2) * 10} 57.500)`}
        />
      ))}
    </svg>
  );
}
