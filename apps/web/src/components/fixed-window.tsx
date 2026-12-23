import { X } from "lucide-react";
import { Dialog } from "radix-ui";
import { type ReactNode, useRef } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface FixedWindowProps {
  title: string;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Looks like a FloatingWindow, but always stays in the same place. The page around it can still be used, and movable
 * windows such as the blackboard open on top, since this one can't be moved out of their way.
 */
export function FixedWindow({ title, open, onClose, children }: FixedWindowProps) {
  const content = useRef<HTMLDivElement>(null);
  const openedFrom = useRef<Element>(null);
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()} modal={false}>
      {/* Fades the page, but lets clicks through so it can still be used. */}
      <div
        aria-hidden
        className={cn(
          "pointer-events-none fixed inset-0 z-30 bg-background/50 transition-opacity duration-200",
          !open && "opacity-0",
        )}
      />
      <Dialog.Portal>
        <Dialog.Content
          ref={content}
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => {
            // The window itself rather than its first button, which closes it.
            event.preventDefault();
            openedFrom.current = document.activeElement;
            content.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (openedFrom.current instanceof HTMLElement) openedFrom.current.focus();
          }}
          // A click on the page or on another window shouldn't throw away a half-filled form.
          onInteractOutside={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => {
            if (!content.current?.contains(event.target as Node)) event.preventDefault();
          }}
          className="fixed inset-x-4 top-[6dvh] z-30 mx-auto flex max-h-[88dvh] max-w-2xl flex-col overflow-hidden rounded-xl border bg-card text-card-foreground shadow-2xl outline-none md:left-64 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          <header className="flex shrink-0 items-center border-b select-none py-1.5 pr-2 pl-5">
            <Dialog.Title className="mr-auto text-sm font-medium">{title}</Dialog.Title>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Close ${title.toLowerCase()}`} title="Close">
                <X aria-hidden />
              </Button>
            </Dialog.Close>
          </header>
          <div className="min-h-0 overflow-y-auto overscroll-contain p-5">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
