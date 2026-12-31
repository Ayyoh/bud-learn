import type { ReactNode } from "react";

/** What Bud can carry, about 44 wide around 0, 0. */
export const holdings = {
  page: (
    <>
      <path d="M-15-21h21l10 10v32h-31z" fill="#ffffff" stroke="#5b6b85" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M-8-6h12M-8 2h16M-8 10h16" stroke="#8ea2c0" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  pencil: (
    <g transform="rotate(25)">
      <path d="M-6-22h12v32l-6 13-6-13z" fill="#f7c33f" />
      <path d="M-6 10h12l-6 13z" fill="#f3dcb8" />
      <path d="M-2.5 17.500h5L0 23z" fill="#2b2b38" />
      <path d="M-6-28h12v8H-6z" fill="#f28a8a" />
    </g>
  ),
  cards: (
    <>
      <rect x="-20" y="-16" width="30" height="36" rx="5" fill="#7c5cf0" transform="rotate(-12)" />
      <rect x="-11" y="-17" width="30" height="36" rx="5" fill="#ffffff" stroke="#7c5cf0" strokeWidth="2.5" transform="rotate(8)" />
      <path d="M-1-4a5 5 0 1 1 6 5v4M5 11v0.5" fill="none" stroke="#7c5cf0" strokeWidth="3.5" strokeLinecap="round" />
    </>
  ),
  calendar: (
    <>
      <rect x="-19" y="-17" width="38" height="37" rx="5" fill="#ffffff" stroke="#5b6b85" strokeWidth="2.5" />
      <path d="M-19-6v-6a5 5 0 0 1 5-5h28a5 5 0 0 1 5 5v6z" fill="#e5484d" />
      <path d="M-9-22v8M9-22v8" stroke="#5b6b85" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M-8 7l6 6L9 1" fill="none" stroke="#4fa564" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  chart: (
    <>
      <rect x="-21" y="-20" width="42" height="40" rx="5" fill="#ffffff" stroke="#5b6b85" strokeWidth="2.5" />
      <path d="M-11 13V4M0 13V-4M11 13v-25" stroke="#7c5cf0" strokeWidth="6" strokeLinecap="round" />
    </>
  ),
  book: (
    <>
      <path d="M0-12C-7-18-17-18-24-15v30c7-3 17-3 24 3 7-6 17-6 24-3v-30C17-18 7-18 0-12z" fill="#3f8ee0" />
      <path d="M0-9C-6-14-14-14-20-12v23c6-2 14-2 20 3 6-5 14-5 20-3v-23C14-14 6-14 0-9z" fill="#ffffff" />
      <path d="M0-9v23M-14-5q5-1 9 1M-14 2q5-1 9 1M14-5q-5-1-9 1M14 2q-5-1-9 1" fill="none" stroke="#8ea2c0" strokeWidth="2" />
    </>
  ),
  bubble: (
    <>
      <path
        d="M-14-20h30a7 7 0 0 1 7 7v14a7 7 0 0 1-7 7H-3l-12 10 2-10h-1a7 7 0 0 1-7-7V-13a7 7 0 0 1 7-7z"
        fill="#ffffff"
        stroke="#5b6b85"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path d="M-9-6v0M1-6v0M11-6v0" stroke="#5b6b85" strokeWidth="6" strokeLinecap="round" />
    </>
  ),
  trophy: (
    <>
      <path d="M-12-14h-8q0 14 11 15M12-14h8q0 14-11 15" fill="none" stroke="#d99a1c" strokeWidth="4" />
      <path d="M-13-20h26v11C13 4 6 8 0 8s-13-4-13-17z" fill="#f7c33f" />
      <path d="M-3 7h6v7h7v6h-20v-6h7z" fill="#d99a1c" />
    </>
  ),
  wrench: (
    <g transform="rotate(35)">
      <path d="M-5-2h10v20a5 5 0 0 1-10 0z" fill="#7b8794" />
      <path d="M-5-24v11h10v-11a13 13 0 0 1 0 24H-5a13 13 0 0 1 0-24z" fill="#9aa5b1" />
    </g>
  ),
} satisfies Record<string, ReactNode>;

export type Holding = keyof typeof holdings;
