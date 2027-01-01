import { conversationDetailSchema, conversationListSchema, createdSchema } from "@budlearn/contracts";
import { type Http, noContent } from "../http.ts";

export const tutor = ({ request }: Http) => ({
  listConversations: (signal?: AbortSignal) => request("/api/conversations", conversationListSchema, { signal }),
  getConversation: (id: string, signal?: AbortSignal) =>
    request(`/api/conversations/${id}`, conversationDetailSchema, { signal }),
  /** The conversation on a document's page, or null before the student asks anything. */
  getDocumentConversation: (documentId: string, signal?: AbortSignal) =>
    request(`/api/documents/${documentId}/conversation`, conversationDetailSchema.nullable(), { signal }),
  /** The latest conversation about a topic, or null when there is none yet. */
  findTopicConversation: (topicId: string, signal?: AbortSignal) =>
    request(`/api/topics/${topicId}/conversation`, createdSchema.nullable(), { signal }),
  deleteConversation: (id: string) => request(`/api/conversations/${id}`, noContent, { method: "DELETE" }),
});
