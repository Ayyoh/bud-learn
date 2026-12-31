import { type DirectMessage, EDIT_MESSAGE_MINUTES, type ReactionFace, reactionFaces } from "@budlearn/contracts";
import { Flag, Layers, Pencil, Pin, PinOff, Reply, SmilePlus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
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
  /** Not there when they can't write. */
  onEdit?: (() => void) | undefined;
  /** Not there when they can't write. */
  onPin?: (() => void) | undefined;
  /** Not there when it has nothing to learn in it. */
  onSaveCard?: (() => void) | undefined;
  onDelete: () => void;
  onReport: () => void;
}

/** What can be done with a message: Bud's faces, answering, changing, pinning and saving it, and taking it back or reporting it. */
export function MessageMenu({ message, onReact, onReply, onEdit, onPin, onSaveCard, onDelete, onReport }: MessageMenuProps) {
  const { mine, from, bud, reactions, canDelete, canEdit, pinned, sentAt } = message;
  const own = reactions.find((reaction) => reaction.mine)?.face;
  /** What was chosen, once the menu is gone: until then it holds the focus, and what opens would lose it. */
  const afterwards = useRef<(() => void) | null>(null);
  // Looked at whenever it opens, because the time to change it runs out while the page is open.
  const [isRecent, setIsRecent] = useState(false);
  // Bud's answers aren't anyone's to report.
  const canReport = !mine && bud === null;
  const showsEdit = onEdit && canEdit && isRecent;
  if (!onReact && !onReply && !onSaveCard && !canDelete && !canReport) return null;
  return (
    <DropdownMenu onOpenChange={(open) => open && setIsRecent(Date.now() - Date.parse(sentAt) < EDIT_MESSAGE_MINUTES * 60_000)}>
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
        onCloseAutoFocus={() => {
          afterwards.current?.();
          afterwards.current = null;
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
            {(onReply ?? onSaveCard ?? (canDelete || canReport)) && <DropdownMenuSeparator />}
          </>
        )}
        {onReply && (
          <DropdownMenuItem onSelect={() => (afterwards.current = onReply)}>
            <Reply aria-hidden />
            Reply
          </DropdownMenuItem>
        )}
        {showsEdit && (
          <DropdownMenuItem onSelect={() => (afterwards.current = onEdit)}>
            <Pencil aria-hidden />
            Edit
          </DropdownMenuItem>
        )}
        {onPin && (
          <DropdownMenuItem onSelect={onPin}>
            {pinned ? <PinOff aria-hidden /> : <Pin aria-hidden />}
            {pinned ? "Unpin" : "Pin for everyone"}
          </DropdownMenuItem>
        )}
        {onSaveCard && (
          <DropdownMenuItem onSelect={() => (afterwards.current = onSaveCard)}>
            <Layers aria-hidden />
            Save as flashcard
          </DropdownMenuItem>
        )}
        {canDelete && (
          <DropdownMenuItem onSelect={() => (afterwards.current = onDelete)}>
            <Trash2 aria-hidden />
            {message.session ? "Call it off" : "Delete for everyone"}
          </DropdownMenuItem>
        )}
        {canReport && (
          <DropdownMenuItem onSelect={() => (afterwards.current = onReport)}>
            <Flag aria-hidden />
            Report
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
