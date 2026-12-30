import { type BannerKey, type Look, OWN_BANNER } from "@budlearn/contracts";
import type { ReactNode } from "react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

const range = (count: number) => Array.from({ length: count }, (_, index) => index);
/** Looks random, but is the same every time. */
const noise = (seed: number) => Math.abs(Math.sin(seed * 12.9898) * 43758.5453) % 1;
const scatter = (count: number) =>
  range(count).map((index) => ({ x: Math.round(noise(index + 1) * 600), y: Math.round(noise(index + 500) * 160), index }));

/** Drawn on 600 by 160. The sides or top and bottom are cut off where the space has another shape. */
const drawings: Record<BannerKey, ReactNode> = {
  notebook: (
    <>
      <rect width="600" height="160" fill="#fdfbf3" />
      {range(8).map((line) => (
        <path key={line} d={`M0 ${20 + line * 20}H600`} stroke="#bcd3ea" strokeWidth="1.5" />
      ))}
      <path d="M70 0V160" stroke="#ef9a9a" strokeWidth="2" />
      <g fill="none" stroke="#3b4a6b" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M430 104c14-40 34-40 40-14s22 26 34-6 26-30 36-8" />
        <path d="M150 58l14 24 14-24zM206 82a13 13 0 1 0 0.1 0M250 56h24v24h-24z" />
      </g>
    </>
  ),
  hills: (
    <>
      <rect width="600" height="160" fill="#bfe3f5" />
      <circle cx="480" cy="42" r="22" fill="#ffd95a" />
      <g fill="#ffffff" opacity="0.9">
        <path d="M110 52a14 14 0 0 1 26-8 18 18 0 0 1 32 6 11 11 0 0 1 2 22h-58a10 10 0 0 1-2-20z" />
        <path d="M330 36a10 10 0 0 1 19-6 13 13 0 0 1 23 4 8 8 0 0 1 1 16h-42a7 7 0 0 1-1-14z" />
      </g>
      <path d="M0 118C90 70 180 80 270 112s210 30 330-22v70H0z" fill="#8fcf86" />
      <path d="M0 140c120-34 230-30 330-6s180 14 270-14v40H0z" fill="#5fae66" />
    </>
  ),
  waves: (
    <>
      <rect width="600" height="160" fill="#d5effa" />
      {["#93d5ee", "#4fb3dc", "#2a86bd", "#1d5f94"].map((color, index) => {
        const y = 50 + index * 28;
        const shift = index % 2 ? -60 : 0;
        return (
          <path
            key={color}
            fill={color}
            d={`M${shift} ${y}${"q30-22 60 0t60 0".repeat(6)}V160H${shift}z`}
          />
        );
      })}
    </>
  ),
  chalkboard: (
    <>
      <rect width="600" height="160" fill="#25443a" />
      <rect x="4" y="4" width="592" height="152" fill="none" stroke="#c89b63" strokeWidth="8" />
      <g fill="none" stroke="#e9f3ec" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.85">
        <path d="M330 118V40M330 118h92M336 110c20-6 34-66 80-62" />
        <circle cx="500" cy="78" r="30" />
        <path d="M500 78l24-18M470 78h60" />
        <path d="M60 116l40-66 40 66z" />
      </g>
      <g fill="#e9f3ec" opacity="0.85" fontFamily="Georgia, serif" fontStyle="italic" fontSize="26">
        <text x="166" y="66">
          a² + b² = c²
        </text>
        <text x="180" y="112">
          E = mc²
        </text>
      </g>
    </>
  ),
  sunset: (
    <>
      <defs>
        <linearGradient id="banner-sunset" x2="0" y2="1">
          <stop stopColor="#5b3b8c" />
          <stop offset="0.5" stopColor="#e2607a" />
          <stop offset="1" stopColor="#ffc06a" />
        </linearGradient>
      </defs>
      <rect width="600" height="160" fill="url(#banner-sunset)" />
      <circle cx="400" cy="112" r="38" fill="#ffe3a1" />
      <path d="M0 116l70-44 54 34 66-56 88 66 60-30 86 38 70-30 106 26v40H0z" fill="#4a2d63" />
      <path d="M0 136c90-22 180-18 290-4s210 8 310-12v40H0z" fill="#2c1b42" />
    </>
  ),
  night: (
    <>
      <defs>
        <linearGradient id="banner-night" x2="0" y2="1">
          <stop stopColor="#0c1033" />
          <stop offset="1" stopColor="#3a3a86" />
        </linearGradient>
      </defs>
      <rect width="600" height="160" fill="url(#banner-night)" />
      {scatter(60).map(({ x, y, index }) => (
        <circle key={index} cx={x} cy={y} r={0.8 + (index % 4) * 0.45} fill="#ffffff" opacity={0.5 + (index % 3) * 0.25} />
      ))}
      <path d="M470 24a30 30 0 1 0 34 44 26 26 0 0 1-34-44z" fill="#ffeeb0" />
      <path d="M150 40l70 22" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
    </>
  ),
  party: (
    <>
      <rect width="600" height="160" fill="#2f2452" />
      {scatter(80).map(({ x, y, index }) => {
        const color = ["#ff7a59", "#ffd166", "#4ecdc4", "#b388ff", "#ff6fae"][index % 5];
        return index % 3 === 0 ? (
          <circle key={index} cx={x} cy={y} r="4" fill={color} />
        ) : (
          <rect key={index} x={x} y={y} width="11" height="5" rx="1.5" fill={color} transform={`rotate(${index * 40} ${x} ${y})`} />
        );
      })}
    </>
  ),
};

interface BannerProps {
  banner: Look["banner"];
  /** Id of the student's own picture, for when that is their banner. */
  picture?: string | null;
  className?: string;
}

export function Banner({ banner, picture, className }: BannerProps) {
  return (
    <div aria-hidden data-banner={banner ?? "none"} className={cn("overflow-hidden bg-muted", className)}>
      {banner === OWN_BANNER && picture && (
        <img key={picture} src={api.pictureUrl(picture)} alt="" className="size-full object-cover" />
      )}
      {banner && banner !== OWN_BANNER && (
        <svg viewBox="0 0 600 160" preserveAspectRatio="xMidYMid slice" className="size-full">
          {drawings[banner]}
        </svg>
      )}
    </div>
  );
}
