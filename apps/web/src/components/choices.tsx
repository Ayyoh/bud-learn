import type { ReactNode } from "react";

interface ChoicesProps<T extends string | number> {
  legend: string;
  name: string;
  options: readonly { value: T; label: ReactNode }[];
  selected: readonly T[];
  onChange: (selected: T[]) => void;
  /** Lets more than one be chosen. */
  multiple?: boolean;
  disabled?: boolean;
}

/** A row of choices, built on real radio buttons or checkboxes. */
export function Choices<T extends string | number>({ legend, name, options, selected, onChange, multiple, disabled }: ChoicesProps<T>) {
  return (
    <fieldset disabled={disabled} className="disabled:pointer-events-none disabled:opacity-50">
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(({ value, label }) => (
          <label
            key={value}
            className="cursor-pointer rounded-md border px-3 py-1.5 text-sm transition-colors select-none hover:bg-accent has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
          >
            <input
              type={multiple ? "checkbox" : "radio"}
              name={name}
              value={value}
              checked={selected.includes(value)}
              onChange={(event) => {
                if (!multiple) onChange([value]);
                else onChange(event.target.checked ? [...selected, value] : selected.filter((other) => other !== value));
              }}
              className="sr-only"
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
