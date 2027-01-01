import { type LearnerProfile, learnerProfileSchema, learningLevels } from "@budlearn/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { Loading, LoadError } from "@/components/query-state";
import { Select } from "@/components/select";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { profileQuery } from "./queries";

const levelNames = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" };

export function LearningForm() {
  const profile = useQuery(profileQuery);
  if (profile.data) return <Fields profile={profile.data} />;
  if (profile.isError) return <LoadError message="Couldn't load this." onRetry={() => void profile.refetch()} />;
  return <Loading label="Loading…" />;
}

function Fields({ profile }: { profile: LearnerProfile }) {
  const queryClient = useQueryClient();
  const [level, setLevel] = useState(profile.level);
  const [invalid, setInvalid] = useState<string>();
  const save = useMutation({
    mutationFn: api.saveProfile,
    onSuccess: (saved) => queryClient.setQueryData(profileQuery.queryKey, saved),
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save.reset();
    const data = new FormData(event.currentTarget);
    const parsed = learnerProfileSchema.safeParse({ level, about: data.get("about") });
    setInvalid(parsed.error?.issues[0]?.message);
    if (parsed.success) save.mutate(parsed.data);
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="level">Your level</Label>
        <Select
          id="level"
          value={level}
          onChange={setLevel}
          options={[{ value: null, label: "Let the tutor work it out" }, ...learningLevels.map((value) => ({ value, label: levelNames[value] }))]}
          className="w-full"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="about">About you</Label>
        <Textarea
          id="about"
          name="about"
          defaultValue={profile.about}
          aria-describedby="about-message"
          aria-invalid={invalid ? true : undefined}
          className="min-h-24"
        />
        <p id="about-message" className={invalid ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
          {invalid ?? "Goals, interests or how you like things explained. The tutor uses this in every chat."}
        </p>
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save"}
        </Button>
        <p role="status" className="text-sm text-muted-foreground">
          {save.isSuccess && "Saved"}
          {save.isError && <span className="text-destructive">Couldn't save. Try again.</span>}
        </p>
      </div>
    </form>
  );
}
