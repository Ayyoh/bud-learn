import type { CurrentUser } from "@budlearn/contracts";
import { Menu } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { followOtherTabs } from "@/features/auth";
import { ChallengeProvider, Challenges } from "@/features/battles";
import { Blackboard, useBoard } from "@/features/blackboard";
import { Calculator, useCalculator } from "@/features/calculator";
import { Presence } from "@/features/friends";
import { MessagesLink, MessagesProvider } from "@/features/messages";
import { NotificationBell, ReadOnPage } from "@/features/notifications";
import { Reminders } from "@/features/planner";
import { ReportProvider } from "@/features/reports";
import { Celebrations } from "@/features/rewards";
import { SendSetProvider } from "@/features/sharing";
import { LiveUpdates } from "./live-updates";
import { Sidebar } from "./sidebar";
import { useOpenTools } from "./use-open-tools";
import { Windows } from "./windows";

/** The frame around every page: the sidebar, reminders and the tools that stay open between pages. */
export function AppShell({ user, children }: { user: CurrentUser; children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(followOtherTabs, []);
  // Held here, above the pages, so the tools stay as they are when the student moves between them.
  const board = useBoard();
  const calculator = useCalculator();
  const { openTools, toggle, controls } = useOpenTools();
  return (
    // Around everything, because the bell can challenge someone too. A chat comes last, since it can do what the others offer.
    <ChallengeProvider>
      <SendSetProvider>
        <ReportProvider>
          <MessagesProvider>
            <div className="min-h-dvh md:grid md:grid-cols-[15rem_1fr]">
              <aside className="sticky top-0 hidden h-dvh border-r md:block">
                <Sidebar user={user} openTools={openTools} onToggleTool={toggle} />
              </aside>
              <header className="sticky top-0 z-10 flex items-center justify-between border-b bg-background px-4 py-3 md:hidden">
                <Logo />
                <MessagesLink className="ml-auto" />
                <NotificationBell />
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
                      onToggleTool={toggle}
                      onNavigate={() => setMenuOpen(false)}
                    />
                  </SheetContent>
                </Sheet>
              </header>
              {/* A page with a lot side by side asks for more room with data-wide, and one that is its own frame for all of it with data-full. */}
              <main className="mx-auto w-full max-w-3xl px-5 py-8 has-data-full:max-w-none has-data-full:p-0 has-data-wide:max-w-[120rem] md:px-10 md:py-12">
                {children}
              </main>
              <LiveUpdates />
              <Presence />
              <ReadOnPage />
              <Reminders />
              <Celebrations />
              <Challenges />
              <Windows />
              {openTools.includes("blackboard") && <Blackboard board={board} {...controls("blackboard")} />}
              {openTools.includes("calculator") && <Calculator calculator={calculator} {...controls("calculator")} />}
            </div>
          </MessagesProvider>
        </ReportProvider>
      </SendSetProvider>
    </ChallengeProvider>
  );
}
