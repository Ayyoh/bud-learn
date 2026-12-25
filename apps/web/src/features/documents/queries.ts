import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api";

const POLL_MS = 1500;

/** Checks back while anything is still being processed. */
export const documentsQuery = queryOptions({
  queryKey: ["documents"],
  queryFn: ({ signal }) => api.listDocuments(signal),
  refetchInterval: ({ state }) => (state.data?.some(({ status }) => status === "processing") ? POLL_MS : false),
});

export const documentQuery = (id: string) =>
  queryOptions({
    queryKey: ["documents", id],
    queryFn: ({ signal }) => api.getDocument(id, signal),
    refetchInterval: ({ state: { data } }) =>
      data?.status === "processing" || data?.guide.status === "processing" ? POLL_MS : false,
  });

/** Never reused from cache: the page takes its starting messages from this once. */
export const documentConversationQuery = (id: string) =>
  queryOptions({
    queryKey: ["documents", id, "conversation"],
    queryFn: ({ signal }) => api.getDocumentConversation(id, signal),
    gcTime: 0,
  });
