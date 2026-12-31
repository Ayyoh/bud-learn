import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { friendsQuery } from "./queries";

/** Whether strangers come across the student. */
export function ListedSetting() {
  const queryClient = useQueryClient();
  const { queryKey } = friendsQuery;
  const { data } = useQuery(friendsQuery);
  const save = useMutation({
    mutationFn: api.setListed,
    scope: { id: "listed" },
    onMutate: (listed) => queryClient.setQueryData(queryKey, (friends) => friends && { ...friends, listed }),
    onError: () => queryClient.invalidateQueries({ queryKey }),
  });
  if (!data) return null;
  return (
    <div className="mt-6">
      <label className="flex cursor-pointer items-start gap-3 rounded-xl border bg-card px-4 py-3">
        <input
          type="checkbox"
          checked={data.listed}
          onChange={(event) => save.mutate(event.target.checked)}
          className="mt-0.5 size-4 shrink-0 accent-foreground"
        />
        <span>
          <span className="block text-sm font-medium">Suggest me to others</span>
          <span className="block text-xs text-muted-foreground">
            You show up on the Friends page and in searches. When this is off, only your exact username finds you.
          </span>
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
