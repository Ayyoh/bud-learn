import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api";

export const conversationsQuery = queryOptions({
  queryKey: ["conversations"],
  queryFn: ({ signal }) => api.listConversations(signal),
});

/** Never reused from cache: an open chat takes its starting messages from this once. */
export const conversationQuery = (id: string) =>
  queryOptions({
    queryKey: ["conversations", id],
    queryFn: ({ signal }) => api.getConversation(id, signal),
    gcTime: 0,
  });
