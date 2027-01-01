import type { PinnedMessage } from "@budlearn/contracts";
import { CalendarClock, ChevronDown, Pin } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { describe } from "./describe";
import { sessionTime } from "./session-card";

/** Study sessions to come and pinned messages, above the chat. One shows, and the others on request. */
export function PinnedBar({ pinned, onOpen }: { pinned: PinnedMessage[]; onOpen: (message: PinnedMessage) => void }) {
  const [open, setOpen] = useState(false);
  if (pinned.length === 0) return null;
  const others = pinned.length - 1;
  return (
    <div className="flex shrink-0 items-start border-b pr-2 text-xs">
      <ul aria-label="Pinned" className="max-h-40 min-w-0 flex-1 overflow-y-auto">
        {(open ? pinned : pinned.slice(0, 1)).map((message) => {
          const Icon = message.startsAt ? CalendarClock : Pin;
          return (
            <li key={message.id}>
              <button
                type="button"
                className="flex w-full items-center gap-3 px-4 py-2 text-left outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
                onClick={() => onOpen(message)}
              >
                <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate">
                  {message.startsAt ? (
                    <>
                      <span className="font-medium">{sessionTime(message.startsAt)}</span> · {message.text}
                    </>
                  ) : (
                    <>
                      <span className="font-medium">{message.mine ? "You" : message.from}</span>: {describe(message)}
                    </>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {others > 0 && (
        <button
          type="button"
          aria-expanded={open}
          aria-label={open ? "Show only the first" : `Show ${others} more pinned`}
          className="my-1 flex h-6 items-center gap-0.5 rounded-md px-1.5 text-muted-foreground tabular-nums outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
          onClick={() => setOpen(!open)}
        >
          {!open && `+${others}`}
          <ChevronDown aria-hidden className={cn("size-3.5 transition-transform", open && "rotate-180")} />
        </button>
      )}
    </div>
  );
}
