import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { Select as SelectPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

interface Option<T> {
  value: T;
  label: string;
}

interface OptionGroup<T> {
  label: string;
  options: Option<T>[];
}

interface SelectProps<T> extends Pick<ComponentProps<"button">, "id" | "disabled" | "className" | "aria-label"> {
  value: T;
  onChange: (value: T) => void;
  options: readonly (Option<T> | OptionGroup<T>)[];
}

const scrollButton = "flex h-7 shrink-0 items-center justify-center text-muted-foreground [&_svg]:size-4";

/** A dropdown that looks the same on every device. Phones would show a picker of their own for the browser's select. */
export function Select<T extends string | number | null>({ value, onChange, options, className, ...trigger }: SelectProps<T>) {
  const all = options.flatMap((entry) => ("options" in entry ? entry.options : entry));
  // Radix only takes text that isn't empty, so choices go by their place in the list.
  const chosen = all.findIndex((option) => option.value === value);
  const item = (option: Option<T>) => (
    <SelectPrimitive.Item
      key={option.value}
      value={String(all.indexOf(option))}
      className="flex cursor-pointer items-center gap-3 rounded-md px-2.5 py-2 text-sm outline-none select-none data-highlighted:bg-accent"
    >
      <span className="min-w-0 flex-1 wrap-anywhere">
        <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
      </span>
      <SelectPrimitive.ItemIndicator>
        <Check aria-hidden className="size-4" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  );
  return (
    <SelectPrimitive.Root
      value={chosen < 0 ? "" : String(chosen)}
      onValueChange={(place) => {
        const option = place === "" ? undefined : all[Number(place)];
        if (option) onChange(option.value);
      }}
    >
      <SelectPrimitive.Trigger
        className={cn(
          "flex h-9 items-center justify-between gap-2 rounded-md border border-input bg-background px-3 text-left text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50",
          className,
        )}
        {...trigger}
      >
        <span className="min-w-0 truncate">
          <SelectPrimitive.Value>{all[chosen]?.label}</SelectPrimitive.Value>
        </span>
        <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={4}
          collisionPadding={8}
          className="z-50 flex max-h-[min(20rem,var(--radix-select-content-available-height))] min-w-(--radix-select-trigger-width) max-w-[calc(100vw-1rem)] flex-col overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-lg data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          <SelectPrimitive.ScrollUpButton className={scrollButton}>
            <ChevronUp aria-hidden />
          </SelectPrimitive.ScrollUpButton>
          <SelectPrimitive.Viewport className="w-full p-1.5">
            {options.map((entry, index) =>
              "options" in entry ? (
                <SelectPrimitive.Group key={`group-${index}`}>
                  <SelectPrimitive.Label className="px-2.5 pt-2 pb-1 text-xs font-medium text-muted-foreground">{entry.label}</SelectPrimitive.Label>
                  {entry.options.map(item)}
                </SelectPrimitive.Group>
              ) : (
                item(entry)
              ),
            )}
          </SelectPrimitive.Viewport>
          <SelectPrimitive.ScrollDownButton className={scrollButton}>
            <ChevronDown aria-hidden />
          </SelectPrimitive.ScrollDownButton>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
