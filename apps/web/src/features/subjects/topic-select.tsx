import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
import { Select } from "@/components/select";
import { Label } from "@/components/ui/label";
import { subjectsQuery } from "./queries";

/** Files something under one of the student's topics, or none. */
export function TopicSelect({ value, onChange }: { value: string | null; onChange: (topicId: string | null) => void }) {
  const id = useId();
  const { data: subjects = [] } = useQuery(subjectsQuery);
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>Topic (optional)</Label>
      <Select
        id={id}
        value={value}
        onChange={onChange}
        options={[
          { value: null, label: "No topic" },
          ...subjects
            .filter(({ topics }) => topics.length > 0)
            .map(({ name, topics }) => ({ label: name, options: topics.map((topic) => ({ value: topic.id, label: topic.name })) })),
        ]}
        className="w-full"
      />
    </div>
  );
}
