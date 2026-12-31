import { type BattleSubject, battleSubjects } from "@budlearn/contracts";
import { Choices } from "@/components/choices";
import { subjectIcons } from "./labels";

interface SubjectChoicesProps {
  /** Has to differ between two that are on the page together. */
  name: string;
  subject: BattleSubject;
  onChange: (subject: BattleSubject) => void;
  disabled?: boolean;
}

export function SubjectChoices({ name, subject, onChange, disabled = false }: SubjectChoicesProps) {
  return (
    <Choices
      legend="Subject"
      name={name}
      disabled={disabled}
      options={battleSubjects.map(({ key, name: label }) => {
        const Icon = subjectIcons[key];
        return {
          value: key,
          label: (
            <span className="flex items-center gap-2">
              <Icon aria-hidden className="size-4" />
              {label}
            </span>
          ),
        };
      })}
      selected={[subject]}
      onChange={([next]) => next && onChange(next)}
    />
  );
}
