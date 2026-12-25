import { OPTION_LIMITS, questionTypes } from "@budlearn/contracts";
import { Plus, X } from "lucide-react";
import { useId } from "react";
import { FormField } from "@/components/form-field";
import { NativeSelect } from "@/components/native-select";
import { TextAreaField } from "@/components/text-area-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Choices } from "@/features/study/choices";
import { typeLabels } from "./labels";
import { type DraftQuestion, withoutOption } from "./own-question";

interface QuestionFieldsProps {
  question: DraftQuestion;
  onChange: (question: DraftQuestion) => void;
  /** Takes a path inside the question, such as "options.1". */
  errorAt: (path: string) => string | undefined;
  autoFocus: boolean;
}

export function QuestionFields({ question, onChange, errorAt, autoFocus }: QuestionFieldsProps) {
  const id = useId();
  const set = (changes: Partial<DraftQuestion>) => onChange({ ...question, ...changes });
  return (
    <>
      <div className="space-y-2">
        <Label htmlFor={id}>Kind of question</Label>
        <NativeSelect
          id={id}
          value={question.type}
          onChange={(event) => {
            const type = questionTypes.find((value) => value === event.target.value);
            if (type) set({ type });
          }}
          className="w-full"
        >
          {questionTypes.map((type) => (
            <option key={type} value={type}>
              {typeLabels[type]}
            </option>
          ))}
        </NativeSelect>
      </div>
      <TextAreaField
        label={question.type === "true_false" ? "Statement" : "Question"}
        autoFocus={autoFocus}
        value={question.prompt}
        error={errorAt("prompt")}
        onChange={(event) => set({ prompt: event.target.value })}
      />
      {question.type === "multiple_choice" && <Options question={question} onChange={onChange} errorAt={errorAt} />}
      {question.type === "true_false" && (
        <div data-invalid={errorAt("answer") && true}>
          <Choices
            legend="Right answer"
            name={`${id}-truth`}
            options={[
              { value: "True", label: "True" },
              { value: "False", label: "False" },
            ]}
            selected={[question.truth]}
            onChange={([truth]) => truth && set({ truth })}
          />
          <FieldError message={errorAt("answer")} />
        </div>
      )}
      {question.type === "identification" && (
        <>
          <FormField
            label="Right answer"
            value={question.answer}
            error={errorAt("answer")}
            onChange={(event) => set({ answer: event.target.value })}
          />
          <FormField
            label="Also accept (optional)"
            hint="Separate other right answers with commas."
            value={question.accepted}
            error={errorAt("accepted") ?? errorAt("accepted.*")}
            onChange={(event) => set({ accepted: event.target.value })}
          />
        </>
      )}
      {question.type === "short_answer" && (
        <TextAreaField
          label="A full answer (AI compares yours with this)"
          value={question.answer}
          error={errorAt("answer")}
          onChange={(event) => set({ answer: event.target.value })}
        />
      )}
      <FormField
        label="Explanation (optional)"
        placeholder="Shown with the results"
        value={question.explanation}
        error={errorAt("explanation")}
        onChange={(event) => set({ explanation: event.target.value })}
      />
    </>
  );
}

function Options({ question, onChange, errorAt }: Pick<QuestionFieldsProps, "question" | "onChange" | "errorAt">) {
  const name = useId();
  const { options, correct } = question;
  const problem = errorAt("options") ?? errorAt("correct");
  return (
    <fieldset data-invalid={problem && true}>
      <legend className="text-sm font-medium">Choices</legend>
      <p className="mt-1 mb-3 text-sm text-muted-foreground">Mark the right one.</p>
      <div className="space-y-2">
        {options.map((option, index) => {
          const error = errorAt(`options.${index}`);
          return (
            // Choices have no identity of their own, and every field shows its value, so the position will do.
            <div key={index}>
              <div className="flex items-center gap-3">
                <input
                  type="radio"
                  name={name}
                  aria-label={`Choice ${index + 1} is right`}
                  checked={correct === index}
                  onChange={() => onChange({ ...question, correct: index })}
                  className="size-4 shrink-0 accent-primary"
                />
                <Input
                  aria-label={`Choice ${index + 1}`}
                  aria-invalid={error ? true : undefined}
                  value={option}
                  onChange={(event) =>
                    onChange({ ...question, options: options.map((other, at) => (at === index ? event.target.value : other)) })
                  }
                />
                {options.length > OPTION_LIMITS.min && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove choice ${index + 1}`}
                    onClick={() => onChange(withoutOption(question, index))}
                  >
                    <X aria-hidden />
                  </Button>
                )}
              </div>
              <FieldError message={error} />
            </div>
          );
        })}
      </div>
      <FieldError message={problem} />
      {options.length < OPTION_LIMITS.max && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="mt-2"
          onClick={() => onChange({ ...question, options: [...options, ""] })}
        >
          <Plus aria-hidden />
          Add choice
        </Button>
      )}
    </fieldset>
  );
}

function FieldError({ message }: { message: string | undefined }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-2 text-sm text-destructive">
      {message}
    </p>
  );
}
