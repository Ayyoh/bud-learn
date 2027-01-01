import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { conversationsQuery } from "@/features/tutor";
import { api } from "@/lib/api";
import { pollWhile } from "@/lib/polling";

/** Checks back while anything is still being processed. */
export const documentsQuery = queryOptions({
  queryKey: ["documents"],
  queryFn: ({ signal }) => api.listDocuments(signal),
  refetchInterval: ({ state }) => pollWhile(state.data?.some(({ status }) => status === "processing")),
});

/** Also brings the list up to date, so a document that has just been read can be chosen for a quiz or deck at once. */
export const documentQuery = (id: string) =>
  queryOptions({
    queryKey: ["documents", id],
    queryFn: async ({ client, signal }) => {
      const document = await api.getDocument(id, signal);
      const { status, error, pageCount } = document;
      client.setQueryData(documentsQuery.queryKey, (list) =>
        list?.map((other) => (other.id === id ? { ...other, status, error, pageCount } : other)),
      );
      return document;
    },
    refetchInterval: ({ state: { data } }) =>
      pollWhile(data?.status === "processing" || data?.guide.status === "processing"),
  });

/** Never reused from cache: the page takes its starting messages from this once. */
export const documentConversationQuery = (id: string) =>
  queryOptions({
    queryKey: ["documents", id, "conversation"],
    queryFn: ({ signal }) => api.getDocumentConversation(id, signal),
    gcTime: 0,
  });

/** Goes to another page with `leave` before anything refreshes, so this one never asks for the deleted document. */
export function useDeleteDocument(id: string, leave: () => Promise<void>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.deleteDocument(id),
    onSuccess: async () => {
      await leave();
      queryClient.removeQueries({ queryKey: documentQuery(id).queryKey });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: documentsQuery.queryKey }),
        queryClient.invalidateQueries({ queryKey: conversationsQuery.queryKey }),
      ]);
    },
  });
}
