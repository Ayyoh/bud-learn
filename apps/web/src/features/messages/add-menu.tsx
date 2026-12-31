import { PICTURE_TYPES } from "@budlearn/contracts";
import { ImagePlus, Layers, Plus } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { BudFace } from "@/features/look";

interface AddMenuProps {
  onPicture: (file: File) => void;
  onSet: () => void;
  /** Only in groups. */
  onAskBud?: (() => void) | undefined;
}

/** What can be sent besides text. */
export function AddMenu({ onPicture, onSet, onAskBud }: AddMenuProps) {
  const input = useRef<HTMLInputElement>(null);
  /** Moves on to the text once the menu is gone, which would take the focus back otherwise. */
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
          onCloseAutoFocus={(event) => {
            if (!afterwards.current) return;
            event.preventDefault();
            afterwards.current();
            afterwards.current = null;
          }}
        >
          <DropdownMenuItem onSelect={() => input.current?.click()}>
            <ImagePlus aria-hidden />
            Picture
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onSet}>
            <Layers aria-hidden />
            Quiz or deck
          </DropdownMenuItem>
          {onAskBud && (
            <DropdownMenuItem onSelect={() => (afterwards.current = onAskBud)}>
              <BudFace face="happy" />
              Ask Bud for everyone
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
