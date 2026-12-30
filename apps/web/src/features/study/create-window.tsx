import { type ReactNode, useState } from "react";
import { Choices } from "@/components/choices";
import { FixedWindow } from "@/components/fixed-window";

interface CreateWindowProps {
  title: string;
  open: boolean;
  onClose: () => void;
  aiForm: ReactNode;
  ownForm: ReactNode;
}

/** Makes a quiz or deck, by AI or by the student. */
export function CreateWindow({ title, open, onClose, aiForm, ownForm }: CreateWindowProps) {
  const [mode, setMode] = useState<"ai" | "own">("ai");
  return (
    <FixedWindow title={title} open={open} onClose={onClose}>
      <div className="mb-5">
        <Choices
          legend="How do you want to make it?"
          name="mode"
          options={[
            { value: "ai", label: "Let AI write it" },
            { value: "own", label: "Write my own" },
          ]}
          selected={[mode]}
          onChange={([value]) => value && setMode(value)}
        />
      </div>
      {mode === "ai" ? aiForm : ownForm}
    </FixedWindow>
  );
}
