import type { ReactionFace } from "@budlearn/contracts";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const INK = "#1f3a2b";
const HEART = "M0 4C-6-1-5-6-2-6-.8-6 0-5 0-4 0-5 .8-6 2-6 5-6 6-1 0 4z";

const eyes = (
  <>
    <ellipse cx="14" cy="23" rx="2.2" ry="2.7" fill={INK} />
    <ellipse cx="26" cy="23" rx="2.2" ry="2.7" fill={INK} />
  </>
);
const line = { fill: "none", stroke: INK, strokeWidth: 1.8, strokeLinecap: "round" } as const;

export const faces: Record<ReactionFace, { label: string; drawing: ReactNode }> = {
  happy: {
    label: "Happy",
    drawing: (
      <>
        {eyes}
        <path d="M15 28.5q5 5 10 0" {...line} />
      </>
    ),
  },
  love: {
    label: "Love it",
    drawing: (
      <>
        <path d={HEART} fill="#e5486a" transform="translate(13.5 23.5) scale(.8)" />
        <path d={HEART} fill="#e5486a" transform="translate(26.5 23.5) scale(.8)" />
        <path d="M15 29q5 5 10 0" {...line} />
      </>
    ),
  },
  laugh: {
    label: "Haha",
    drawing: (
      <>
        <path d="M11 23.5q3-4.5 6 0M23 23.5q3-4.5 6 0" {...line} />
        <path d="M14.5 27.5h11c0 7.5-11 7.5-11 0z" fill={INK} />
        <path d="M17 31.8c1.8-1.6 4.2-1.6 6 0-1.8 1.7-4.2 1.7-6 0z" fill="#f28a8a" />
      </>
    ),
  },
  wow: {
    label: "Wow",
    drawing: (
      <>
        <circle cx="14" cy="22.5" r="3" fill={INK} />
        <circle cx="26" cy="22.5" r="3" fill={INK} />
        <circle cx="15" cy="21.5" r="1" fill="#fff" />
        <circle cx="27" cy="21.5" r="1" fill="#fff" />
        <ellipse cx="20" cy="30.5" rx="2.6" ry="3.4" fill={INK} />
      </>
    ),
  },
  sad: {
    label: "Sad",
    drawing: (
      <>
        {eyes}
        <path d="M15.5 31.5q4.5-4.5 9 0" {...line} />
        <path d="M28.5 26.5c2 2.8 2 5 0 5s-2-2.2 0-5z" fill="#5aa9e6" />
      </>
    ),
  },
  sleepy: {
    label: "Sleepy",
    drawing: <path d="M11 23.5q3 2.8 6 0M23 23.5q3 2.8 6 0M18 30h4" {...line} />,
  },
};

/** Bud's head alone, small enough to put on a message. */
export const BudFace = ({ face, className }: { face: ReactionFace; className?: string }) => (
  <svg viewBox="0 0 40 40" aria-hidden className={cn("shrink-0", className)}>
    <path d="M20 10V5" stroke="#4fa564" strokeWidth="2" strokeLinecap="round" />
    <path d="M20 6C21 1 26 0 29 2 28 6 24 8 20 6zM20 6C19 1 14 0 11 2 12 6 16 8 20 6z" fill="#7cc784" />
    <ellipse cx="20" cy="24" rx="17" ry="15" fill="#a5dba4" />
    <circle cx="8.5" cy="28" r="2.4" fill="#f5a3a3" opacity="0.7" />
    <circle cx="31.5" cy="28" r="2.4" fill="#f5a3a3" opacity="0.7" />
    {faces[face].drawing}
  </svg>
);
