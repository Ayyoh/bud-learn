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

/** Asked afresh on each visit, but never while the student is writing: the answer could take their draft away. */
export const topicConversationQuery = (topicId: string) =>
  queryOptions({
    queryKey: ["topic-conversation", topicId],
    queryFn: ({ signal }) => api.findTopicConversation(topicId, signal),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
