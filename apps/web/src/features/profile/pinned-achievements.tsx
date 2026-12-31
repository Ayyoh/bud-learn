import { type AchievementKey, achievements, MAX_PINS, type ProfileCard } from "@budlearn/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { EmptyNote } from "@/components/empty-note";
import { Button } from "@/components/ui/button";
import { AchievementBadge } from "@/features/rewards";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Section } from "./section";

type Shown = NonNullable<ProfileCard["achievements"]>;

/** The achievements a student is proudest of, or the newest ones until they choose. */
export function PinnedAchievements({ pins, unlocked, own }: Shown & { own: boolean }) {
  const [choosing, setChoosing] = useState(false);
  const newest = unlocked.toSorted((a, b) => b.unlockedAt.localeCompare(a.unlockedAt)).map(({ key }) => key);
  const shown = (pins.length > 0 ? pins : newest).slice(0, MAX_PINS);
  return (
    <Section
      title="Achievements"
      className="col-span-full"
      aside={
        <span className="flex items-center gap-3">
          {unlocked.length} of {achievements.length}
          {own && unlocked.length > 0 && !choosing && (
            <Button variant="outline" size="sm" onClick={() => setChoosing(true)}>
              Choose
            </Button>
          )}
        </span>
      }
    >
      {choosing ? (
        <Chooser unlocked={newest} pins={pins} onClose={() => setChoosing(false)} />
      ) : shown.length > 0 ? (
        <ul className="grid gap-3 sm:grid-cols-3 @4xl:gap-2">
          {shown.map((key) => (
            <li key={key} className="flex items-center gap-3 rounded-xl border bg-card p-4 @4xl:p-3">
              <Details achievementKey={key} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyNote>{own ? "Finish a quiz to unlock your first one." : "None yet"}</EmptyNote>
      )}
    </Section>
  );
}

function Chooser({ unlocked, pins, onClose }: { unlocked: AchievementKey[]; pins: AchievementKey[]; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [chosen, setChosen] = useState(pins);
  const save = useMutation({
    mutationFn: async () => {
      await api.savePins(chosen);
      await queryClient.invalidateQueries({ queryKey: ["profile-card"] });
    },
    onSuccess: onClose,
  });
  return (
    <div className="rounded-xl border bg-card p-4">
      <fieldset>
        <legend className="mb-3 text-sm text-muted-foreground">
          Pick up to {MAX_PINS} to show first. With none picked, your newest ones show.
        </legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {unlocked.map((key) => {
            const checked = chosen.includes(key);
            const full = !checked && chosen.length >= MAX_PINS;
            return (
              <label
                key={key}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-lg border p-3 has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                  checked && "border-foreground bg-accent",
                  full && "cursor-not-allowed opacity-50",
                )}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={checked}
                  disabled={full}
                  onChange={() => setChosen(checked ? chosen.filter((other) => other !== key) : [...chosen, key])}
                />
                <Details achievementKey={key} />
              </label>
            );
          })}
        </div>
      </fieldset>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button size="sm" disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? "Saving…" : "Save"}
        </Button>
        <Button size="sm" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        {save.isError && (
          <p role="alert" className="text-sm text-destructive">
            Couldn't save. Try again.
          </p>
        )}
      </div>
    </div>
  );
}

function Details({ achievementKey }: { achievementKey: AchievementKey }) {
  const achievement = achievements.find(({ key }) => key === achievementKey);
  if (!achievement) return null;
  return (
    <>
      <AchievementBadge metric={achievement.metric} unlocked />
      <span className="min-w-0">
        <span className="block text-sm font-medium">{achievement.title}</span>
        <span className="block text-xs text-muted-foreground">{achievement.description}</span>
      </span>
    </>
  );
}
