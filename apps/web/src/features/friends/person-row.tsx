import type { Person } from "@budlearn/contracts";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Avatar } from "@/features/look";

interface PersonRowProps {
  person: Person;
  /** Under the name, instead of the username. */
  detail?: ReactNode;
  /** Shows a dot on their picture. */
  online?: boolean;
  /** Opens them here instead of going to their profile page. */
  onOpen?: () => void;
  /** What can be done with them. */
  children?: ReactNode;
}

/** Someone in a list. Their name opens their profile. */
export function PersonRow({
  person: { username, name, border, avatar },
  detail = `@${username}`,
  online = false,
  onOpen,
  children,
}: PersonRowProps) {
  const className =
    "group flex min-w-40 flex-1 items-center gap-3 rounded-md text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50";
  const who = (
    <>
      <span className="relative shrink-0">
        <Avatar name={name} border={border} picture={avatar} className="size-10 text-sm" />
        {online && <span aria-hidden className="absolute right-0 bottom-0 size-3 rounded-full bg-online ring-2 ring-card" />}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium group-hover:underline">{name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {online && "Online · "}
          {detail}
        </span>
      </span>
    </>
  );
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
      {onOpen ? (
        <button type="button" aria-haspopup="dialog" className={className} onClick={onOpen}>
          {who}
        </button>
      ) : (
        <Link to="/people/$username" params={{ username }} className={className}>
          {who}
        </Link>
      )}
      {children && <div className="flex items-center gap-2">{children}</div>}
    </li>
  );
}
