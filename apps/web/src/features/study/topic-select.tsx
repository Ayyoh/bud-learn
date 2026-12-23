import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
import { NativeSelect } from "@/components/native-select";
import { Label } from "@/components/ui/label";
import { subjectsQuery } from "@/features/subjects/queries";

/** Files something under one of the student's topics, or none. */
export function TopicSelect({ value, onChange }: { value: string | null; onChange: (topicId: string | null) => void }) {
  const id = useId();
  const { data: subjects = [] } = useQuery(subjectsQuery);
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>Topic (optional)</Label>
      <NativeSelect id={id} value={value ?? ""} onChange={(event) => onChange(event.target.value || null)} className="w-full">
        <option value="">No topic</option>
        {subjects
          .filter(({ topics }) => topics.length > 0)
          .map(({ id, name, topics }) => (
            <optgroup key={id} label={name}>
              {topics.map((topic) => (
                <option key={topic.id} value={topic.id}>
                  {topic.name}
                </option>
              ))}
            </optgroup>
          ))}
      </NativeSelect>
    </div>
  );
}
