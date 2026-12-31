import type { SetKind } from "@budlearn/contracts";
import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export const sharedSetsQuery = queryOptions({
  queryKey: ["shared-sets"],
  queryFn: ({ signal }) => api.listSharedSets(signal),
});

/**
 * Takes a copy of what was sent, or turns it down, which is only for what a friend sent. In a group it goes by the message.
 * `onAdded` runs before anything refreshes.
 */
export function useAnswerShared(sent: { sharedId: string } | { messageId: string }, onAdded?: (added: { kind: SetKind; id: string }) => Promise<void>) {
  const queryClient = useQueryClient();
  const refresh = (...keys: string[]) =>
    Promise.all([sharedSetsQuery.queryKey, ["messages"], ...keys.map((key) => [key])].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  const add = useMutation({
    mutationFn: () => ("sharedId" in sent ? api.addSharedSet(sent.sharedId) : api.addSentSet(sent.messageId)),
    onSuccess: async (added) => {
      await onAdded?.(added);
      // It may have brought a new subject or topic along.
      await refresh("quizzes", "decks", "subjects");
    },
  });
  const dismiss = useMutation({ mutationFn: async () => {
      if ("sharedId" in sent) await api.dismissSharedSet(sent.sharedId);
    }, onSettled: () => refresh() });
  return { add, dismiss, isBusy: add.isPending || add.isSuccess || dismiss.isPending, error: add.error ?? dismiss.error };
}
