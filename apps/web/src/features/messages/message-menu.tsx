import { type DirectMessage, type ReactionFace, reactionFaces } from "@budlearn/contracts";
import { Flag, Reply, SmilePlus, Trash2 } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { BudFace, faces } from "@/features/look";
import { cn } from "@/lib/utils";

interface MessageMenuProps {
  message: DirectMessage;
  /** Null takes the student's face off it. Not there when they can't react. */
  onReact?: ((face: ReactionFace | null) => void) | undefined;
  /** Not there when they can't write. */
  onReply?: (() => void) | undefined;
  onDelete: () => void;
  onReport: () => void;
}

/** What can be done with a message: Bud's faces, answering it, and taking it back or reporting it. */
export function MessageMenu({ message: { mine, from, bud, reactions, canDelete }, onReact, onReply, onDelete, onReport }: MessageMenuProps) {
  const own = reactions.find((reaction) => reaction.mine)?.face;
  const isReplying = useRef(false);
  // Bud's answers aren't anyone's to report.
  const canReport = !mine && bud === null;
  if (!onReact && !onReply && !canDelete && !canReport) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={mine ? "Options for your message" : `Options for ${bud ? "Bud" : from.name}'s message`}
          // Out of the way until it is needed, except on touch screens, which have no hover.
          className="rounded-full text-muted-foreground opacity-0 group-focus-within/message:opacity-100 group-hover/message:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-60"
        >
          <SmilePlus aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={mine ? "end" : "start"}
        className="min-w-0"
        onCloseAutoFocus={(event) => {
          if (!isReplying.current) return;
          // On to the text, instead of back to the button.
          isReplying.current = false;
          event.preventDefault();
          onReply?.();
        }}
      >
        {onReact && (
          <>
            <div role="group" aria-label="React" className="flex gap-0.5">
              {reactionFaces.map((face) => (
                <DropdownMenuItem
                  key={face}
                  aria-label={own === face ? `Take back ${faces[face].label}` : faces[face].label}
                  title={faces[face].label}
                  onSelect={() => onReact(own === face ? null : face)}
                  className={cn("w-auto p-1 [&_svg]:size-8 [&_svg]:transition-transform motion-safe:data-highlighted:[&_svg]:scale-115", own === face && "bg-accent")}
                >
                  <BudFace face={face} />
                </DropdownMenuItem>
              ))}
            </div>
            {(onReply ?? (canDelete || canReport)) && <DropdownMenuSeparator />}
          </>
        )}
        {onReply && (
          <DropdownMenuItem onSelect={() => (isReplying.current = true)}>
            <Reply aria-hidden />
            Reply
          </DropdownMenuItem>
        )}
        {canDelete && (
          <DropdownMenuItem onSelect={onDelete}>
            <Trash2 aria-hidden />
            Delete for everyone
          </DropdownMenuItem>
        )}
        {canReport && (
          <DropdownMenuItem onSelect={onReport}>
            <Flag aria-hidden />
            Report
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
