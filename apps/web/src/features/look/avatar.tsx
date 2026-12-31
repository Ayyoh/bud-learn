import type { BorderKey } from "@budlearn/contracts";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

function initials(name: string): string {
  const words = name.trim().split(/\s+/);
  const letters = words.length > 1 ? [words[0], words.at(-1)] : [words[0]];
  return letters.map((word) => [...(word ?? "")][0] ?? "").join("").toUpperCase();
}

/** The ring drawn around the avatar. */
const rings: Record<BorderKey, string> = {
  ink: "bg-foreground",
  ember: "bg-linear-to-tr from-red-600 via-orange-500 to-yellow-400",
  ocean: "bg-linear-to-tr from-blue-700 via-sky-500 to-teal-300",
  forest: "bg-linear-to-tr from-green-800 via-emerald-500 to-lime-300",
  candy: "bg-[repeating-conic-gradient(var(--color-pink-500)_0_30deg,var(--color-pink-100)_30deg_60deg)]",
  gold: "bg-[conic-gradient(#b45309,#fde68a,#d97706,#fef3c7,#b45309,#fde68a,#b45309)]",
  aurora: "bg-[conic-gradient(#8b5cf6,#06b6d4,#34d399,#facc15,#f472b6,#8b5cf6)] motion-safe:animate-[spin_6s_linear_infinite]",
};

interface AvatarProps {
  name: string;
  border?: BorderKey | null;
  /** Id of the student's own picture. Their initials show without one, and until it has loaded. */
  picture?: string | null;
  className?: string;
}

export function Avatar({ name, border, picture, className }: AvatarProps) {
  return (
    <span
      aria-hidden
      className={cn("relative flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-medium", className)}
    >
      {border && <span data-border={border} className={cn("absolute inset-0 rounded-full", rings[border])} />}
      {border && <span className="absolute inset-[7%] rounded-full bg-background" />}
      <span
        className={cn(
          "absolute flex items-center justify-center overflow-hidden rounded-full bg-primary text-primary-foreground",
          border ? "inset-[11%]" : "inset-0",
        )}
      >
        {initials(name)}
        {picture && <img key={picture} src={api.pictureUrl(picture)} alt="" className="absolute inset-0 size-full object-cover" />}
      </span>
    </span>
  );
}
