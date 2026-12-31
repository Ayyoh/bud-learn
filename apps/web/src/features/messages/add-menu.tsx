import { PICTURE_TYPES } from "@budlearn/contracts";
import { CalendarClock, ImagePlus, Layers, Plus, UsersRound } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { BudFace } from "@/features/look";

interface AddMenuProps {
  onPicture: (file: File) => void;
  onSet: () => void;
  /** What only groups have. */
  group?: { onQuiz: () => void; onSession: () => void; onAskBud: () => void } | undefined;
}

/** What can be sent besides text. */
export function AddMenu({ onPicture, onSet, group }: AddMenuProps) {
  const input = useRef<HTMLInputElement>(null);
  /** What was chosen, once the menu is gone: until then it holds the focus, and what opens would lose it. */
  const afterwards = useRef<(() => void) | null>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        hidden
        aria-label="Picture to send"
        accept={PICTURE_TYPES.join(",")}
        onChange={({ target }) => {
          const file = target.files?.[0];
          // So the same picture can be chosen again.
          target.value = "";
          if (file) onPicture(file);
        }}
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="icon" aria-label="Add to your message" title="Add to your message">
            <Plus aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          side="top"
          onCloseAutoFocus={() => {
            afterwards.current?.();
            afterwards.current = null;
          }}
        >
          <DropdownMenuItem onSelect={() => input.current?.click()}>
            <ImagePlus aria-hidden />
            Picture
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => (afterwards.current = onSet)}>
            <Layers aria-hidden />
            Quiz or deck
          </DropdownMenuItem>
          {group && (
            <>
              <DropdownMenuItem onSelect={() => (afterwards.current = group.onQuiz)}>
                <UsersRound aria-hidden />
                Group quiz
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => (afterwards.current = group.onSession)}>
                <CalendarClock aria-hidden />
                Study session
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => (afterwards.current = group.onAskBud)}>
                <BudFace face="happy" />
                Ask Bud for everyone
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
