import type { PictureKind } from "@budlearn/contracts";
import { Camera } from "lucide-react";
import { type ComponentProps, useState } from "react";
import { FixedWindow } from "@/components/fixed-window";
import { Button } from "@/components/ui/button";
import { PictureForm } from "./picture-form";

const titles: Record<PictureKind, string> = { avatar: "Profile picture", banner: "Banner picture" };

type PictureButtonProps = Omit<ComponentProps<typeof Button>, "onClick"> & { kind: PictureKind };

/** Opens the window where the student puts up their own picture. */
export function PictureButton({ kind, children, ...props }: PictureButtonProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button {...props} onClick={() => setOpen(true)}>
        {children ?? <Camera aria-hidden />}
      </Button>
      <FixedWindow title={titles[kind]} open={open} onClose={() => setOpen(false)}>
        <PictureForm kind={kind} onDone={() => setOpen(false)} />
      </FixedWindow>
    </>
  );
}
