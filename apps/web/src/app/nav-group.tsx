import { useLocation } from "@tanstack/react-router";
import { ChevronDown, type LucideIcon } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { cn } from "@/lib/utils";

interface NavGroupProps {
  label: string;
  icon: LucideIcon;
  /** Addresses of the pages inside, to show which group the student is in while it is closed. */
  paths: readonly string[];
  className: string;
  activeClassName: string;
  children: ReactNode;
}

/** Pages under one name in the sidebar. Stays open or closed as the student left it. */
export function NavGroup({ label, icon: Icon, paths, className, activeClassName, children }: NavGroupProps) {
  const storageKey = `budlearn-${label.toLowerCase()}-open`;
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(storageKey) === "true";
    } catch {
      return false;
    }
  });
  const inside = useLocation({
    select: ({ pathname }) => paths.some((path) => pathname === path || pathname.startsWith(`${path}/`)),
  });
  const id = useId();

  function toggle() {
    setOpen(!open);
    try {
      localStorage.setItem(storageKey, String(!open));
    } catch {
      // It still opens and closes; it just isn't remembered.
    }
  }

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={toggle}
        className={cn("w-full cursor-pointer", className, inside && (open ? "text-foreground" : activeClassName))}
      >
        <Icon aria-hidden className="size-4" />
        {label}
        <ChevronDown aria-hidden className={cn("ml-auto size-4 transition-transform duration-200", !open && "-rotate-90")} />
      </button>
      <div
        id={id}
        // Keeps the hidden pages out of reach of the keyboard and screen readers while they slide away.
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-200 motion-reduce:transition-none",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr] opacity-0",
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="mt-1 ml-5 flex flex-col gap-1 border-l pl-2">{children}</div>
        </div>
      </div>
    </div>
  );
}
