import { useState } from "react";
import type { ToolId } from "./navigation";

/** Which tools are open, the front one last. */
export function useOpenTools() {
  const [openTools, setOpenTools] = useState<ToolId[]>([]);
  const close = (id: ToolId) => setOpenTools((open) => open.filter((other) => other !== id));
  const bringToFront = (id: ToolId) =>
    setOpenTools((open) => (open.at(-1) === id ? open : [...open.filter((other) => other !== id), id]));
  return {
    openTools,
    toggle: (id: ToolId) => (openTools.includes(id) ? close(id) : bringToFront(id)),
    /** What a tool's window needs to know. */
    controls: (id: ToolId) => ({
      front: openTools.at(-1) === id,
      onActivate: () => bringToFront(id),
      onClose: () => close(id),
    }),
  };
}
