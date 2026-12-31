import type { Person } from "@budlearn/contracts";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Avatar } from "@/features/look";

interface PersonRowProps {
  person: Person;
  /** Under the name, instead of the username. */
  detail?: ReactNode;
  /** What can be done with them. */
  children?: ReactNode;
}

/** Someone in a list. Their name opens their profile. */
export function PersonRow({ person: { username, name, border, avatar }, detail = `@${username}`, children }: PersonRowProps) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
      <Link
        to="/people/$username"
        params={{ username }}
        className="flex min-w-40 flex-1 items-center gap-3 rounded-md outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Avatar name={name} border={border} picture={avatar} className="size-10 text-sm" />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{name}</span>
          <span className="block truncate text-xs text-muted-foreground">{detail}</span>
        </span>
      </Link>
      {children && <div className="flex items-center gap-2">{children}</div>}
    </li>
  );
}
