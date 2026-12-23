import { Choices } from "./choices";

export type CreateMode = "ai" | "own";

export function CreateModeChoice({ mode, onChange }: { mode: CreateMode; onChange: (mode: CreateMode) => void }) {
  return (
    <div className="mb-4">
      <Choices
        legend="How do you want to make it?"
        name="mode"
        options={[
          { value: "ai", label: "Let AI write it" },
          { value: "own", label: "Write my own" },
        ]}
        selected={[mode]}
        onChange={([value]) => value && onChange(value)}
      />
    </div>
  );
}
