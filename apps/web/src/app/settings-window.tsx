import { useLocation } from "@tanstack/react-router";
import { GraduationCap, Lock, LogOut, type LucideIcon, SunMoon, UserRound } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Modal } from "@/components/modal";
import { NameForm, SignOut } from "@/features/auth";
import { UsernameSettings, VisibilitySettings } from "@/features/friends";
import { LearningForm, PrivacyForm } from "@/features/profile";
import { ThemePicker } from "@/features/theme";
import { cn } from "@/lib/utils";

interface Section {
  /** Also what a link puts after the # to start there. */
  id: string;
  label: string;
  icon: LucideIcon;
  /** When the label alone doesn't say it all. */
  title?: string;
  content: ReactNode;
}

const sections: Section[] = [
  {
    id: "profile",
    label: "Profile",
    icon: UserRound,
    content: (
      <>
        <NameForm />
        <div className="mt-6">
          <UsernameSettings />
        </div>
      </>
    ),
  },
  { id: "learning", label: "How you learn", icon: GraduationCap, content: <LearningForm /> },
  {
    id: "privacy",
    label: "Privacy",
    icon: Lock,
    title: "Who can see your profile",
    content: (
      <>
        <PrivacyForm />
        <div className="mt-6">
          <VisibilitySettings />
        </div>
      </>
    ),
  },
  { id: "theme", label: "Theme", icon: SunMoon, content: <ThemePicker /> },
  { id: "sign-out", label: "Sign out", icon: LogOut, content: <SignOut /> },
];

/** Everything the student can set, over the page they are on. */
export function SettingsWindow({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal title="Settings" size="lg" open={open} onClose={onClose}>
      <Sections />
    </Modal>
  );
}

/** How far below the top a section counts as reached. */
const REACHED = 48;

/** All sections below each other. Choosing one slides to it, and scrolling shows on the left which one is in view. */
function Sections() {
  const hash = useLocation({ select: (location) => location.hash });
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(() => Math.max(0, sections.findIndex(({ id }) => id === hash)));
  /** The section to stay at while those above it are still loading. Null once the student moves by themselves. */
  const held = useRef<number | null>(active);

  const topOf = (index: number) => (content.current?.children[index] as HTMLElement | undefined)?.offsetTop ?? 0;

  useEffect(() => {
    if (!content.current) return;
    const observer = new ResizeObserver(() => {
      if (held.current !== null) scroller.current?.scrollTo({ top: topOf(held.current), behavior: "instant" });
    });
    observer.observe(content.current);
    return () => observer.disconnect();
  }, []);

  function slideTo(index: number) {
    held.current = index;
    scroller.current?.scrollTo({ top: topOf(index) });
    // For whoever goes on with the keyboard.
    (content.current?.children[index] as HTMLElement | undefined)?.focus({ preventScroll: true });
  }
  function followScroll() {
    const top = (scroller.current?.scrollTop ?? 0) + REACHED;
    setActive(Math.max(0, sections.findLastIndex((_, index) => topOf(index) <= top)));
  }
  const letGo = () => {
    held.current = null;
  };

  return (
    <div className="flex h-[min(36rem,76dvh)] flex-col gap-5 sm:flex-row sm:gap-6">
      <nav aria-label="Sections" className="shrink-0 sm:w-44 sm:border-r sm:pr-4">
        <div className="relative flex flex-wrap gap-1 sm:flex-col">
          {/* Moves along with the content. On phones the buttons wrap, so there each has its own background. */}
          <span
            aria-hidden
            className="absolute inset-x-0 top-0 h-10 rounded-md bg-accent transition-transform duration-300 max-sm:hidden motion-reduce:transition-none"
            style={{ transform: `translateY(calc(${active} * (100% + 0.25rem)))` }}
          />
          {sections.map(({ id, label, icon: Icon }, index) => (
            <button
              key={id}
              type="button"
              aria-current={index === active ? "true" : undefined}
              onClick={() => slideTo(index)}
              className={cn(
                "relative flex h-9 items-center gap-2 rounded-md px-3 text-sm whitespace-nowrap outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 sm:h-10 sm:gap-3",
                index === active ? "font-medium text-foreground max-sm:bg-accent" : "text-muted-foreground",
              )}
            >
              <Icon aria-hidden className="size-4" />
              {label}
            </button>
          ))}
        </div>
      </nav>
      <div
        ref={scroller}
        onScroll={followScroll}
        onWheel={letGo}
        onTouchMove={letGo}
        onPointerDown={letGo}
        onKeyDown={letGo}
        className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 motion-safe:scroll-smooth"
      >
        {/* The last one fills the view, so that it can be slid to the top like the others. */}
        <div ref={content} className="[&>:last-child]:min-h-[min(36rem,76dvh)]">
          {sections.map(({ id, label, title = label, icon: Icon, content }) => (
            <section key={id} id={id} aria-labelledby={`${id}-title`} tabIndex={-1} className="border-b py-8 outline-none first:pt-1 last:border-b-0">
              <h2 id={`${id}-title`} className="mb-5 flex items-center gap-3 font-medium">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-card">
                  <Icon aria-hidden className="size-4" />
                </span>
                {title}
              </h2>
              <div className="max-w-md">{content}</div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
