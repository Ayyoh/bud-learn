import type { CurrentUser } from "@budlearn/contracts";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Logo } from "@/components/logo";
import { AccountMenu } from "@/features/auth";
import { NotificationBell } from "@/features/notifications";
import { RewardSummary } from "@/features/rewards";
import { cn } from "@/lib/utils";
import { NavGroup } from "./nav-group";
import { navigation, type Page, type ToolId, tools } from "./navigation";

const navItem =
  "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground";
const activeNavItem = "bg-accent font-medium text-foreground";

interface SidebarProps {
  user: CurrentUser;
  openTools: ToolId[];
  onToggleTool: (id: ToolId) => void;
  onNavigate?: () => void;
}

export function Sidebar({ user, openTools, onToggleTool, onNavigate }: SidebarProps) {
  const pageLink = ({ to, label, icon: Icon, ...page }: Page) => (
    <Link
      key={to}
      to={to}
      {...(onNavigate && { onClick: onNavigate })}
      className={navItem}
      activeProps={{ className: activeNavItem }}
    >
      <Icon aria-hidden className="size-4" />
      {label}
      {"arrow" in page && <ArrowRight aria-hidden className="ml-auto size-4" />}
    </Link>
  );

  return (
    <div className="flex h-full flex-col p-4">
      <div className="flex min-h-9 items-center justify-between py-1 pl-2">
        <Logo />
        {/* In the menu on phones there is one beside the menu already. */}
        {!onNavigate && <NotificationBell />}
      </div>
      <RewardSummary onNavigate={onNavigate} />
      <nav aria-label="Main" className="my-4 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
        {navigation.map((item) =>
          "pages" in item ? (
            <NavGroup
              key={item.label}
              label={item.label}
              icon={item.icon}
              paths={item.pages.map(({ to }) => to)}
              className={navItem}
              activeClassName={activeNavItem}
            >
              {item.pages.map(pageLink)}
            </NavGroup>
          ) : (
            pageLink(item)
          ),
        )}
      </nav>
      <div role="group" aria-label="Tools" className="mb-3 grid grid-cols-2 gap-1">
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
              className={cn(
                "flex items-center justify-center gap-2 rounded-md px-1 py-2 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
                open && activeNavItem,
              )}
            >
              <Icon aria-hidden className="size-4 shrink-0" />
              {label}
            </button>
          );
        })}
      </div>
      <div className="border-t pt-3">
        <AccountMenu user={user} compact={Boolean(onNavigate)} onNavigate={onNavigate} />
      </div>
    </div>
  );
}
