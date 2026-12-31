import { X } from "lucide-react";
import { Dialog } from "radix-ui";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const widths = { md: "max-w-2xl", lg: "max-w-3xl", xl: "max-w-6xl" };

interface ModalProps {
  title: string;
  open: boolean;
  onClose: () => void;
  size?: keyof typeof widths;
  /** Stays open when the student clicks beside it, for when closing it undoes something. */
  sticky?: boolean;
  /** Stays in view below what scrolls. */
  footer?: ReactNode;
  children: ReactNode;
}

/** A window that takes over: the page behind it dims and can't be used until this is closed. */
export function Modal({ title, open, onClose, size = "md", sticky = false, footer, children }: ModalProps) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          aria-describedby={undefined}
          onInteractOutside={(event) => sticky && event.preventDefault()}
          className={cn(
            "fixed inset-x-4 top-1/2 z-50 mx-auto flex max-h-[94dvh] -translate-y-1/2 flex-col overflow-hidden rounded-2xl border bg-background shadow-2xl outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95",
            widths[size],
          )}
        >
          <header className="flex shrink-0 items-center border-b py-1.5 pr-2 pl-5">
            <Dialog.Title className="mr-auto truncate text-sm font-medium">{title}</Dialog.Title>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Close ${title.toLowerCase()}`} title="Close">
                <X aria-hidden />
              </Button>
            </Dialog.Close>
          </header>
          <div className="min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5">{children}</div>
          {footer && <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t px-4 py-3 sm:px-5">{footer}</footer>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
