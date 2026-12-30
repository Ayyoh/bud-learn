import type { CurrentUser } from "@budlearn/contracts";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Logo } from "@/components/logo";
import { AccountMenu } from "@/features/auth";
import { RewardSummary } from "@/features/rewards";
import { ConversationLinks, conversationsQuery } from "@/features/tutor";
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
  const { data: conversations = [] } = useQuery(conversationsQuery);

  const pageLink = ({ to, label, icon: Icon }: Page) => (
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
  );

  return (
    <div className="flex h-full flex-col p-4">
      <div className="px-2 py-1">
        <Logo />
      </div>
      <RewardSummary onNavigate={onNavigate} />
      <nav aria-label="Main" className="mt-6 flex flex-col gap-1">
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
      <section aria-label="Recent chats" className="my-4 min-h-0 flex-1 overflow-y-auto">
        {conversations.length > 0 && (
          <>
            <h2 className="px-3 py-2 text-xs font-medium text-muted-foreground">Recent chats</h2>
            <ConversationLinks conversations={conversations} onNavigate={onNavigate} />
          </>
        )}
      </section>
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
