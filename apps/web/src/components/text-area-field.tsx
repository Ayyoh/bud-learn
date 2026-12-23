import { type ComponentProps, useId } from "react";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface TextAreaFieldProps extends Omit<ComponentProps<typeof Textarea>, "id"> {
  label: string;
  error?: string | undefined;
}

export function TextAreaField({ label, error, ...props }: TextAreaFieldProps) {
  const id = useId();
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Textarea
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-message` : undefined}
        {...props}
      />
      {error && (
        <p id={`${id}-message`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
