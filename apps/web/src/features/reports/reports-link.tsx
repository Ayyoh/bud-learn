import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Flag } from "lucide-react";
import { reportAccessQuery } from "./queries";

interface ReportsLinkProps {
  className: string;
  activeClassName: string;
  onNavigate?: (() => void) | undefined;
}

/** Leads moderators to the reports, with how many wait. Nobody else sees it. */
export function ReportsLink({ className, activeClassName, onNavigate }: ReportsLinkProps) {
  const { data } = useQuery(reportAccessQuery);
  if (!data?.isModerator) return null;
  return (
    <Link to="/reports" className={className} activeProps={{ className: activeClassName }} {...(onNavigate && { onClick: onNavigate })}>
      <Flag aria-hidden className="size-4" />
      Reports
      {data.open > 0 && (
        <span className="ml-auto text-xs tabular-nums">
          {data.open}
          <span className="sr-only"> open</span>
        </span>
      )}
    </Link>
  );
}
