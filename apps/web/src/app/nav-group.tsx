import type { LucideIcon } from "lucide-react";
import { type ReactNode, useId } from "react";

interface NavGroupProps {
  label: string;
  icon: LucideIcon;
  children: ReactNode;
}

/** Pages under one name in the sidebar. The name is only a heading, so nothing opens or closes. */
export function NavGroup({ label, icon: Icon, children }: NavGroupProps) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} className="flex items-center gap-3 px-3 py-1.5 text-sm text-muted-foreground">
        <Icon aria-hidden className="size-4" />
        {label}
      </p>
      <div className="ml-5 flex flex-col gap-0.5 border-l pl-2">{children}</div>
    </div>
  );
}
