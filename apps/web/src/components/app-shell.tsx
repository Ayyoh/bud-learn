import type { CurrentUser } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  Calculator as CalculatorIcon,
  FileText,
  House,
  Layers,
  Library,
  ListChecks,
  LogOut,
  Menu,
  MessageCircle,
  Presentation,
  Settings,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Blackboard } from "@/features/blackboard/blackboard";
import { useBoard } from "@/features/blackboard/use-board";
import { Calculator } from "@/features/calculator/calculator";
import { useCalculator } from "@/features/calculator/use-calculator";
import { authClient } from "@/features/auth/auth-client";
import { ConversationLinks } from "@/features/tutor/conversation-links";
import { conversationsQuery } from "@/features/tutor/queries";
import { cn } from "@/lib/utils";

const navigation = [
  { to: "/", label: "Home", icon: House },
  { to: "/tutor", label: "Tutor", icon: MessageCircle },
  { to: "/documents", label: "Documents", icon: FileText },
  { to: "/quizzes", label: "Quizzes", icon: ListChecks },
  { to: "/flashcards", label: "Flashcards", icon: Layers },
  { to: "/subjects", label: "Subjects", icon: Library },
] as const;

const navItem =
  "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground";
const activeNavItem = "bg-accent font-medium text-foreground";

/** Tools that open in a window over any page. */
const tools = [
  { id: "blackboard", label: "Blackboard", icon: Presentation },
  { id: "calculator", label: "Calculator", icon: CalculatorIcon },
] as const;
type ToolId = (typeof tools)[number]["id"];

interface SidebarProps {
  user: CurrentUser;
  openTools: ToolId[];
  onToggleTool: (id: ToolId) => void;
  onNavigate?: () => void;
}

function Sidebar({ user, openTools, onToggleTool, onNavigate }: SidebarProps) {
  const { data: conversations = [] } = useQuery(conversationsQuery);
  const [status, setStatus] = useState<"idle" | "pending" | "failed">("idle");

  async function signOut() {
    setStatus("pending");
    const result = await authClient.signOut().catch(() => null);
    if (!result || result.error) {
      setStatus("failed");
      return;
    }
    // A full page load drops everything cached for this student.
    window.location.assign("/sign-in");
  }

  return (
    <div className="flex h-full flex-col p-4">
      <div className="px-2 py-1">
        <Logo />
      </div>
      <nav aria-label="Main" className="mt-6 flex flex-col gap-1">
        {navigation.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            {...(onNavigate && { onClick: onNavigate })}
            className={navItem}
            activeProps={{ className: activeNavItem }}
          >
            <Icon aria-hidden className="size-4" />
            {label}
          </Link>
        ))}
        {tools.map(({ id, label, icon: Icon }) => {
          const open = openTools.includes(id);
          return (
            <button
              key={id}
              type="button"
              aria-expanded={open}
              onClick={() => {
                onToggleTool(id);
                onNavigate?.();
              }}
              className={cn(navItem, open && "text-foreground")}
            >
              <Icon aria-hidden className="size-4" />
              {label}
              {open && <span aria-hidden className="ml-auto size-1.5 rounded-full bg-foreground" />}
            </button>
          );
        })}
        <Link
          to="/settings"
          {...(onNavigate && { onClick: onNavigate })}
          className={navItem}
          activeProps={{ className: activeNavItem }}
        >
          <Settings aria-hidden className="size-4" />
          Settings
        </Link>
      </nav>
      <section aria-label="Recent chats" className="my-4 min-h-0 flex-1 overflow-y-auto">
        {conversations.length > 0 && (
          <>
            <h2 className="px-3 py-2 text-xs font-medium text-muted-foreground">Recent chats</h2>
            <ConversationLinks conversations={conversations} onNavigate={onNavigate} />
          </>
        )}
      </section>
      <div className="border-t pt-4">
        <p className="truncate px-3 text-sm font-medium">{user.name}</p>
        <p className="truncate px-3 text-xs text-muted-foreground">{user.email}</p>
        <Button
          variant="ghost"
          className="mt-2 w-full justify-start gap-3 text-muted-foreground"
          disabled={status === "pending"}
          onClick={signOut}
        >
          <LogOut aria-hidden />
          Sign out
        </Button>
        {status === "failed" && (
          <p role="alert" className="px-3 pt-1 text-xs text-destructive">
            Couldn't sign out. Try again.
          </p>
        )}
      </div>
    </div>
  );
}

export function AppShell({ user, children }: { user: CurrentUser; children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  // Held here, above the pages, so the tools stay as they are when the student moves between them.
  const board = useBoard();
  const calculator = useCalculator();
  /** The open tools, the front one last. */
  const [openTools, setOpenTools] = useState<ToolId[]>([]);
  const close = (id: ToolId) => setOpenTools((open) => open.filter((other) => other !== id));
  const bringToFront = (id: ToolId) =>
    setOpenTools((open) => (open.at(-1) === id ? open : [...open.filter((other) => other !== id), id]));
  const toggleTool = (id: ToolId) => (openTools.includes(id) ? close(id) : bringToFront(id));
  const controls = (id: ToolId) => ({
    front: openTools.at(-1) === id,
    onActivate: () => bringToFront(id),
    onClose: () => close(id),
  });
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_1fr]">
      <aside className="sticky top-0 hidden h-dvh border-r md:block">
        <Sidebar user={user} openTools={openTools} onToggleTool={toggleTool} />
      </aside>
      <header className="sticky top-0 z-10 flex items-center justify-between border-b bg-background px-4 py-3 md:hidden">
        <Logo />
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Open menu">
              <Menu aria-hidden />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-72 gap-0 p-0">
            <SheetTitle className="sr-only">Menu</SheetTitle>
            <SheetDescription className="sr-only">Pages and account</SheetDescription>
            <Sidebar
              user={user}
              openTools={openTools}
              onToggleTool={toggleTool}
              onNavigate={() => setMenuOpen(false)}
            />
          </SheetContent>
        </Sheet>
      </header>
      <main className="mx-auto w-full max-w-3xl px-5 py-8 md:px-10 md:py-12">{children}</main>
      {openTools.includes("blackboard") && <Blackboard board={board} {...controls("blackboard")} />}
      {openTools.includes("calculator") && <Calculator calculator={calculator} {...controls("calculator")} />}
    </div>
  );
}
