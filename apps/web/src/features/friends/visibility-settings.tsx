import type { Friends } from "@budlearn/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { friendsQuery } from "./queries";

/** Whether strangers come across the student, and whether friends see when they are online. */
export function VisibilitySettings() {
  const { data } = useQuery(friendsQuery);
  if (!data) return null;
  return (
    <div className="space-y-3">
      <Setting
        name="listed"
        checked={data.listed}
        save={api.setListed}
        label="Suggest me to others"
        hint="You show up on the Friends page and in searches. When this is off, only your exact username finds you."
      />
      <Setting
        name="showOnline"
        checked={data.showOnline}
        save={api.setShowOnline}
        label="Show when I'm online"
        hint="Friends see a green dot while you have BudLearn open. Nobody else does."
      />
    </div>
  );
}

interface SettingProps {
  name: keyof Friends & ("listed" | "showOnline");
  checked: boolean;
  save: (checked: boolean) => Promise<unknown>;
  label: string;
  hint: string;
}

function Setting({ name, checked, save: send, label, hint }: SettingProps) {
  const queryClient = useQueryClient();
  const { queryKey } = friendsQuery;
  const save = useMutation({
    mutationFn: (next: boolean) => send(next),
    scope: { id: name },
    onMutate: (next) => queryClient.setQueryData(queryKey, (friends) => friends && { ...friends, [name]: next }),
    onError: () => queryClient.invalidateQueries({ queryKey }),
  });
  return (
    <div>
      <label className="flex cursor-pointer items-start gap-3 rounded-xl border bg-card px-4 py-3">
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => save.mutate(event.target.checked)}
          className="mt-0.5 size-4 shrink-0 accent-foreground"
        />
        <span>
          <span className="block text-sm font-medium">{label}</span>
          <span className="block text-xs text-muted-foreground">{hint}</span>
        </span>
      </label>
      {save.isError && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          Couldn't save. Try again.
        </p>
      )}
    </div>
  );
}
